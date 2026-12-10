from __future__ import annotations

import gc
import json
import os
import re
import tempfile
import threading
from pathlib import Path
from typing import Any

import gradio as gr
import spaces
import torch
from torch import nn

LTX_MODEL = "Lightricks/LTX-Video"
WAN_MODEL = "Wan-AI/Wan2.1-T2V-1.3B-Diffusers"
WEIGHTS_PATH = Path(os.environ.get("OMNI_WEIGHTS_PATH", Path(__file__).parent / "weights" / "omnivideogen_v1_custom.safetensors"))
MAX_DURATION_SECONDS = 8
MAX_FRAMES = 97
PIPELINE_LOCK = threading.Lock()
_ACTIVE_PIPELINE: Any = None
_ACTIVE_MODEL: str | None = None


class OmniExpertRouter(nn.Module):
    """Small prompt-feature router. Compatible expert weights can override its defaults."""

    def __init__(self) -> None:
        super().__init__()
        self.projection = nn.Linear(8, 3)
        with torch.no_grad():
            self.projection.weight.zero_()
            self.projection.bias.zero_()
            # Columns are LTX, Wan, and balanced/general respectively.
            self.projection.weight[0, 0] = 1.2
            self.projection.weight[0, 1] = 0.7
            self.projection.weight[0, 2] = 0.4
            self.projection.weight[1, 3] = 1.3
            self.projection.weight[1, 4] = 0.8
            self.projection.weight[1, 5] = 0.5
            self.projection.weight[2, 6] = 0.8
            self.projection.weight[2, 7] = 0.8

    @staticmethod
    def features(prompt: str, duration: float) -> torch.Tensor:
        text = prompt.lower()
        words = re.findall(r"[a-z0-9]+", text)
        fast_terms = ("fast", "quick", "high-fps", "high fps", "slow motion", "loop", "short")
        complex_terms = ("physics", "fluid", "water", "cloth", "smoke", "explosion", "cinematic", "photoreal", "realistic", "complex", "waves", "fire")
        motion_terms = ("running", "flying", "tracking", "chase", "orbit", "camera", "action", "moving")
        fast = sum(text.count(term) for term in fast_terms)
        complex_score = sum(text.count(term) for term in complex_terms)
        motion = sum(text.count(term) for term in motion_terms)
        duration_score = min(max(duration / MAX_DURATION_SECONDS, 0.0), 1.0)
        unique_ratio = len(set(words)) / max(len(words), 1)
        return torch.tensor([fast / 3, motion / 4, 1 - duration_score, complex_score / 4, duration_score, min(len(words) / 80, 1), unique_ratio, 1.0], dtype=torch.float32)

    def route(self, prompt: str, duration: float) -> tuple[str, list[float]]:
        logits = self.projection(self.features(prompt, duration).to(self.projection.weight.device))
        probabilities = torch.softmax(logits, dim=-1).detach().float().cpu().tolist()
        # Explicit semantic rules make routing explainable and make default weights useful.
        text = prompt.lower()
        complexity = any(term in text for term in ("physics", "fluid", "water", "cloth", "smoke", "explosion", "cinematic", "photoreal", "fire"))
        high_fps = any(term in text for term in ("high-fps", "high fps", "fast", "quick", "short", "loop"))
        if complexity and not high_fps:
            return "wan", probabilities
        if high_fps or duration <= 3:
            return "ltx", probabilities
        return ("wan" if probabilities[1] > probabilities[0] else "ltx"), probabilities


class LatentAdapter(nn.Module):
    """Numerically stable broadcast affine adapter for 5-D diffusion latents."""

    def __init__(self) -> None:
        super().__init__()
        self.scale = nn.Parameter(torch.zeros(1, 1, 1, 1, 1))
        self.bias = nn.Parameter(torch.zeros(1, 1, 1, 1, 1))

    def forward(self, latents: torch.Tensor) -> torch.Tensor:
        if latents.ndim != 5:
            return latents
        return latents * (1.0 + self.scale.to(dtype=latents.dtype)) + self.bias.to(dtype=latents.dtype)


router = OmniExpertRouter()
latent_adapter = LatentAdapter()


def _load_custom_weights() -> dict[str, Any]:
    """Load only known, shape-compatible tensors; unknown model tensors are safely ignored."""
    if not WEIGHTS_PATH.is_file():
        return {"loaded": False, "path": str(WEIGHTS_PATH), "matched_tensors": 0}
    try:
        from safetensors.torch import load_file
        checkpoint = load_file(str(WEIGHTS_PATH), device="cpu")
    except Exception as exc:
        return {"loaded": False, "path": str(WEIGHTS_PATH), "matched_tensors": 0, "warning": f"Checkpoint could not be read: {exc}"}

    targets = {**{f"router.{key}": value for key, value in router.state_dict().items()}, **{f"latent_adapter.{key}": value for key, value in latent_adapter.state_dict().items()}}
    accepted: dict[str, torch.Tensor] = {}
    for key, value in checkpoint.items():
        normalized = key.removeprefix("module.").removeprefix("omni.")
        if normalized in targets and value.shape == targets[normalized].shape and torch.isfinite(value).all():
            accepted[normalized] = value
    router_state = {key.removeprefix("router."): value for key, value in accepted.items() if key.startswith("router.")}
    adapter_state = {key.removeprefix("latent_adapter."): value for key, value in accepted.items() if key.startswith("latent_adapter.")}
    router.load_state_dict(router_state, strict=False)
    latent_adapter.load_state_dict(adapter_state, strict=False)
    return {"loaded": bool(accepted), "path": str(WEIGHTS_PATH), "matched_tensors": len(accepted)}


WEIGHT_STATUS = _load_custom_weights()


def _gpu_status() -> dict[str, Any]:
    if not torch.cuda.is_available():
        return {"available": False, "name": None, "total_vram_bytes": 0, "free_vram_bytes": 0, "used_vram_bytes": 0, "error": "CUDA device is not available in this Space runtime."}
    try:
        free, total = torch.cuda.mem_get_info()
        return {
            "available": True,
            "name": torch.cuda.get_device_name(0),
            "total_vram_bytes": int(total),
            "free_vram_bytes": int(free),
            "used_vram_bytes": int(total - free),
            "allocated_vram_bytes": int(torch.cuda.memory_allocated(0)),
            "reserved_vram_bytes": int(torch.cuda.memory_reserved(0)),
        }
    except Exception as exc:
        return {"available": False, "name": None, "total_vram_bytes": 0, "free_vram_bytes": 0, "used_vram_bytes": 0, "error": str(exc)}


def _plan(prompt: str, duration: float, vram: dict[str, Any]) -> dict[str, Any]:
    expert, scores = router.route(prompt, duration)
    free_gib = int(vram.get("free_vram_bytes", 0)) / (1024 ** 3)
    # Conservative budgets: ZeroGPU allocations can have overhead and are time-bounded.
    if free_gib >= 18:
        width, height, steps = 768, 512, 16
    elif free_gib >= 12:
        width, height, steps = 768, 512, 10
    elif free_gib >= 7:
        width, height, steps = 640, 384, 8
    else:
        width, height, steps = 640, 384, 4
    duration = max(1.0, min(float(duration), MAX_DURATION_SECONDS))
    fps = 24 if expert == "ltx" else 16
    frames = max(9, min(MAX_FRAMES, int(duration * fps)))
    # Both video pipelines work most reliably with a 4n+1 frame count.
    frames = max(9, ((frames - 1) // 4) * 4 + 1)
    return {"expert": expert, "router_scores": scores, "width": width, "height": height, "steps": steps, "fps": fps, "frames": frames, "duration_seconds": duration, "free_vram_gib": round(free_gib, 2)}


def _load_pipeline(expert: str, plan: dict[str, Any]):
    global _ACTIVE_PIPELINE, _ACTIVE_MODEL
    model_id = LTX_MODEL if expert == "ltx" else WAN_MODEL
    if _ACTIVE_PIPELINE is not None and _ACTIVE_MODEL == model_id:
        return _ACTIVE_PIPELINE
    if _ACTIVE_PIPELINE is not None:
        del _ACTIVE_PIPELINE
        _ACTIVE_PIPELINE = None
        _ACTIVE_MODEL = None
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    from diffusers import LTXPipeline, WanPipeline
    pipeline_class = LTXPipeline if expert == "ltx" else WanPipeline
    dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
    pipeline = pipeline_class.from_pretrained(model_id, torch_dtype=dtype, use_safetensors=True)
    pipeline.to("cuda")
    if hasattr(pipeline, "enable_attention_slicing"):
        pipeline.enable_attention_slicing("auto")
    if hasattr(pipeline, "vae") and hasattr(pipeline.vae, "enable_slicing"):
        pipeline.vae.enable_slicing()
    _ACTIVE_PIPELINE, _ACTIVE_MODEL = pipeline, model_id
    return pipeline


def _save_video(output: Any, fps: int) -> str:
    frames = getattr(output, "frames", None)
    if frames is None:
        frames = getattr(output, "videos", None)
    if frames is None:
        raise RuntimeError("Diffusers pipeline returned no video frames.")
    if isinstance(frames, torch.Tensor):
        tensor = frames.detach().float().cpu()
        if tensor.ndim == 5:
            tensor = tensor[0]
        if tensor.shape[0] in (3, 4):
            tensor = tensor.permute(1, 2, 3, 0)
        frames = [frame.numpy() for frame in tensor]
    elif isinstance(frames, list) and frames and isinstance(frames[0], list):
        frames = frames[0]
    from diffusers.utils import export_to_video
    output_path = str(Path(tempfile.gettempdir()) / f"nexus-{os.getpid()}-{next(tempfile._get_candidate_names())}.mp4")
    export_to_video(frames, output_path, fps=fps)
    if not Path(output_path).is_file() or Path(output_path).stat().st_size < 1024:
        raise RuntimeError("Video encoder did not produce a valid MP4 file.")
    return output_path


@spaces.GPU(duration=90)
def predict_video(prompt: str, duration_seconds: float, negative_prompt: str, seed: int) -> tuple[str, dict[str, Any]]:
    """Route prompt to a compact video model and render within the ZeroGPU call budget."""
    if not prompt or not prompt.strip():
        raise gr.Error("Enter a descriptive video prompt.")
    if not torch.cuda.is_available():
        raise gr.Error("A ZeroGPU CUDA allocation was not granted. Please retry when the Space GPU is available.")
    duration_seconds = max(1.0, min(float(duration_seconds), MAX_DURATION_SECONDS))
    with PIPELINE_LOCK:
        vram = _gpu_status()
        plan = _plan(prompt.strip(), duration_seconds, vram)
        try:
            pipeline = _load_pipeline(plan["expert"], plan)
            generator = torch.Generator(device="cuda").manual_seed(int(seed) if int(seed) >= 0 else torch.seed())

            def adapt_latents(_pipeline, _step: int, _timestep, callback_kwargs: dict[str, Any]) -> dict[str, Any]:
                latents = callback_kwargs.get("latents")
                if isinstance(latents, torch.Tensor) and latents.ndim == 5:
                    callback_kwargs["latents"] = latent_adapter.to(device=latents.device, dtype=latents.dtype)(latents)
                return callback_kwargs

            call: dict[str, Any] = {
                "prompt": prompt.strip(),
                "width": plan["width"],
                "height": plan["height"],
                "num_frames": plan["frames"],
                "num_inference_steps": plan["steps"],
                "generator": generator,
            }
            if negative_prompt.strip():
                call["negative_prompt"] = negative_prompt.strip()
            # Diffusers pipeline versions with callback support can apply loaded latent adapter weights.
            try:
                output = pipeline(**call, callback_on_step_end=adapt_latents, callback_on_step_end_tensor_inputs=["latents"])
            except TypeError as exc:
                if "callback_on_step_end" not in str(exc):
                    raise
                output = pipeline(**call)
            video_path = _save_video(output, plan["fps"])
            metadata = {
                "status": "ok",
                "model": LTX_MODEL if plan["expert"] == "ltx" else WAN_MODEL,
                "expert": plan["expert"],
                "router_scores": plan["router_scores"],
                "resolution": f"{plan['width']}x{plan['height']}",
                "frames": plan["frames"],
                "fps": plan["fps"],
                "num_inference_steps": plan["steps"],
                "duration_seconds": plan["duration_seconds"],
                "vram": _gpu_status(),
                "custom_weights": WEIGHT_STATUS,
            }
            return video_path, metadata
        except gr.Error:
            raise
        except Exception as exc:
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
            raise gr.Error(f"Video generation failed ({plan['expert']} route): {exc}") from exc


def health() -> dict[str, Any]:
    """JSON health endpoint for NEXUS engine checks; does not allocate GPU."""
    return {
        "status": "ok" if torch.cuda.is_available() else "degraded",
        "service": "nexus-zerogpu-space",
        "gpu": _gpu_status(),
        "models": {"ltx": LTX_MODEL, "wan": WAN_MODEL},
        "max_gpu_seconds": 90,
        "custom_weights": WEIGHT_STATUS,
    }


with gr.Blocks(title="NEXUS X OS · ZeroGPU Video Engine") as demo:
    gr.Markdown("# NEXUS X OS · OmniFrame ZeroGPU\nSelf-reflective LTX/Wan prompt routing with a quota-aware VRAM plan.")
    with gr.Row():
        with gr.Column(scale=3):
            prompt = gr.Textbox(label="Video prompt", placeholder="A fast cinematic drone shot over a neon city", lines=4, max_lines=8)
            negative = gr.Textbox(label="Negative prompt", value="blurry, watermark, distorted anatomy", lines=2)
            with gr.Row():
                duration = gr.Slider(1, MAX_DURATION_SECONDS, value=4, step=1, label="Duration (seconds)")
                seed = gr.Number(value=-1, precision=0, label="Seed (-1 = random)")
            generate = gr.Button("Generate video", variant="primary")
        with gr.Column(scale=2):
            video = gr.Video(label="Generated MP4", format="mp4")
            report = gr.JSON(label="Router and VRAM telemetry")
    generate.click(predict_video, inputs=[prompt, duration, negative, seed], outputs=[video, report], api_name="predict")
    gr.Button("Health status").click(health, inputs=[], outputs=gr.JSON(label="Health JSON"), api_name="health")

if __name__ == "__main__":
    demo.queue(max_size=8).launch(server_name="0.0.0.0", server_port=int(os.environ.get("PORT", "7860")))

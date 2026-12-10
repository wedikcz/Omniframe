---
sdk: gradio
sdk_version: 5.9.1
app_file: app.py
suggested_hardware: zero-a10g
---

# NEXUS X OS: OmniFrame ZeroGPU

A standalone Hugging Face ZeroGPU Space for prompt-routed short video generation. The app exposes Gradio API endpoints `predict` and `health` for the NEXUS OmniFrame server.

## Router and quota policy

The router chooses **Lightricks/LTX-Video** for short, fast, high-FPS, or loop-style shots and **Wan-AI/Wan2.1-T2V-1.3B-Diffusers** for prompts emphasizing cinematic realism, fluid/cloth/smoke/fire, or complex physical motion. Durations are bounded to eight seconds. At generation time it queries live CUDA free VRAM and selects 768×512 or 640×384 with conservative step counts; `@spaces.GPU(duration=90)` scopes inference to the ZeroGPU allocation.

Models are loaded lazily, one at a time, into the Space GPU. First-request model download/startup time and provider-side capacity are outside this repository's control; the 90-second GPU allocation is not a guarantee that every prompt/model cold start completes. If a call exceeds Space limits, the caller should use its configured OCI fallback.

## Custom weights

If `weights/omnivideogen_v1_custom.safetensors` exists (or `OMNI_WEIGHTS_PATH` points to a file), the app safely loads shape-compatible `router.*` and `latent_adapter.*` tensors. Unrecognized tensors are ignored rather than applied to an incompatible diffusion model. The adapter starts as an identity mapping and applies only when the installed Diffusers pipeline provides latent tensors in its step callback.

## Deploy

1. Create a new Hugging Face Space and select **Gradio** with **ZeroGPU (A10G)** hardware.
2. Upload `app.py`, `requirements.txt`, and this README to the Space root.
3. Set `HF_SPACE_URL` in the NEXUS server to the Space slug (`owner/space`) or its `https://<space>.hf.space` URL. Set an `HF_TOKEN` secret if needed for private Space access.
4. Install custom weights only when licensed and compatible with the router/adapter parameter shapes.

The Space returns generated video and a router/VRAM report from `predict`. `health` returns JSON telemetry without requesting GPU time.

## API

- `predict(prompt, duration_seconds, negative_prompt, seed)` → generated MP4 plus metadata JSON.
- `health()` → service, CUDA/VRAM, model, quota and custom-checkpoint status.

The UI registers these named Gradio endpoints with `api_name="predict"` and `api_name="health"`.

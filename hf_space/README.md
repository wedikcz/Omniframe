---
sdk: gradio
sdk_version: 5.9.1
app_file: app.py
suggested_hardware: zero-a10g
---

# NEXUS X OS: OmniFrame ZeroGPU

A standalone Hugging Face ZeroGPU Space for prompt-routed short video generation. It exposes Gradio API endpoints `predict` and `health` for the NEXUS OmniFrame server.

## Routing

- **Lightricks/LTX-Video** is selected for short, fast, high-FPS, loop, and time-sensitive shots.
- **Wan-AI/Wan2.1-T2V-1.3B-Diffusers** is selected for cinematic realism and prompts involving fluid, cloth, smoke, fire, physics, or complex motion.
- Incoming durations are capped at eight seconds. The live CUDA VRAM plan chooses 768×512 or 640×384 and conservatively lowers inference steps from 16 to 4 when free memory is limited.
- The function is wrapped with `@spaces.GPU(duration=90)`.

## Custom weights

Place a compatible `weights/omnivideogen_v1_custom.safetensors` file in the Space or set `OMNI_WEIGHTS_PATH` to another checkpoint path. `OmniExpertRouter` and `LatentAdapter` load only tensors with exact known names and compatible shapes. Unknown tensors are ignored.

## Deploy

1. Create a Hugging Face Gradio Space and select **ZeroGPU - A10G**.
2. Upload `app.py`, `requirements.txt`, and this README to the Space root.
3. Set `HF_SPACE_URL` in NEXUS to `owner/space` or `https://<space>.hf.space`; set `HF_TOKEN` for private access.

## API

- `predict(prompt, duration_seconds, negative_prompt, seed)` returns an MP4 path and JSON metadata.
- `health()` returns JSON CUDA/VRAM, router model, quota, and custom-weight status.

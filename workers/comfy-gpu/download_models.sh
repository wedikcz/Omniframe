#!/usr/bin/env bash
set -euo pipefail

# Automatický downloader bezplatných Open-Weight modelů pro OmniFrame AI.
# Vahy se ukládají do /models (externí svazek) — nikdy se necommitují do Gitu.

MODELS_ROOT="${MODELS_ROOT:-/models}"
mkdir -p \
  "${MODELS_ROOT}/checkpoints" \
  "${MODELS_ROOT}/unet" \
  "${MODELS_ROOT}/clip" \
  "${MODELS_ROOT}/vae" \
  "${MODELS_ROOT}/loras" \
  "${MODELS_ROOT}/upscale_models" \
  "${MODELS_ROOT}/audio" \
  "${MODELS_ROOT}/3d" \
  "${MODELS_ROOT}/ocr" \
  "${MODELS_ROOT}/bgremove"

if ! command -v huggingface-cli >/dev/null 2>&1; then
  echo "Instaluji huggingface_hub CLI..."
  pip install --quiet --upgrade "huggingface_hub[cli]"
fi

if [[ -n "${HF_TOKEN:-}" ]]; then
  huggingface-cli login --token "${HF_TOKEN}" --add-to-git-credential >/dev/null
fi

download_file() {
  local repo="$1"
  local file="$2"
  local dest="$3"
  echo "Stahuji ${repo}/${file} -> ${dest}"
  huggingface-cli download "${repo}" "${file}" --local-dir "${dest}" --local-dir-use-symlinks False
}

# --- Obraz (Open-Weight) ---
download_file "Kijai/flux-fp8" "flux1-dev-fp8.safetensors" "${MODELS_ROOT}/unet"
download_file "Kijai/flux-fp8" "flux1-schnell-fp8.safetensors" "${MODELS_ROOT}/unet"
download_file "black-forest-labs/FLUX.1-Kontext-dev" "README.md" "${MODELS_ROOT}/checkpoints/flux_kontext"
download_file "comfyanonymous/flux_text_encoders" "clip_l.safetensors" "${MODELS_ROOT}/clip"
download_file "comfyanonymous/flux_text_encoders" "t5xxl_fp8_e4m3fn.safetensors" "${MODELS_ROOT}/clip"
download_file "stabilityai/stable-diffusion-xl-base-1.0" "sd_xl_base_1.0.safetensors" "${MODELS_ROOT}/checkpoints"

# --- Video (Open-Weight) ---
download_file "Wan-AI/Wan2.2-I2V-14B-720P" "README.md" "${MODELS_ROOT}/checkpoints/wan22"
download_file "Wan-AI/Wan2.1-T2V-14B" "README.md" "${MODELS_ROOT}/checkpoints/wan21"
download_file "Lightricks/LTX-Video" "README.md" "${MODELS_ROOT}/checkpoints/ltx_video"
download_file "tencent/HunyuanVideo" "README.md" "${MODELS_ROOT}/checkpoints/hunyuan"

# --- Hlas, Přepis (Whisper) & Hudba ---
download_file "SWivid/F5-TTS" "F5TTS_Base/model_1200000.safetensors" "${MODELS_ROOT}/audio/f5_tts"
download_file "hexgrad/Kokoro-82M" "README.md" "${MODELS_ROOT}/audio/kokoro_82m"
download_file "openai/whisper-large-v3-turbo" "README.md" "${MODELS_ROOT}/audio/whisper_v3_turbo"
download_file "hkchengrex/MMAudio" "README.md" "${MODELS_ROOT}/audio/mmaudio"

# --- Upscale, Odebrání pozadí, 3D & OCR ---
download_file "Kijai/SUPIR_pruned" "SUPIR-v0F_fp16.safetensors" "${MODELS_ROOT}/upscale_models"
download_file "briaai/RMBG-2.0" "README.md" "${MODELS_ROOT}/bgremove/rmbg_2"
download_file "tencent/Hunyuan3D-2" "README.md" "${MODELS_ROOT}/3d/hunyuan3d_2"
download_file "microsoft/TRELLIS-image-large" "README.md" "${MODELS_ROOT}/3d/trellis"
download_file "ds4sd/docling-models" "README.md" "${MODELS_ROOT}/ocr/docling"

# --- Lokální Ollama Open-Weight LLM / Kód / Embeddings ---
if command -v ollama >/dev/null 2>&1; then
  echo "Stahuji doporučené open-weight modely do Ollamy..."
  ollama pull deepseek-r1:14b || true
  ollama pull qwen2.5-coder:32b || true
  ollama pull bge-m3 || true
else
  echo "TIP: Pro lokální LLM/kód/RAG nainstalujte Ollamu (https://ollama.com) a spusťte:"
  echo "  ollama pull deepseek-r1:14b"
  echo "  ollama pull qwen2.5-coder:32b"
  echo "  ollama pull bge-m3"
fi

echo "Všechny bezplatné Open-Weight modely OmniFrame AI jsou připravené pod ${MODELS_ROOT}."

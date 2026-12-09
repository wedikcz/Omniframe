import json
from pathlib import Path

def generate_colab_notebook():
    omni_gen = Path("engine/omni_video_gen.py").read_text(encoding="utf-8")
    worker = Path("engine/worker.py").read_text(encoding="utf-8")

    notebook = {
        "cells": [
            {
                "cell_type": "markdown",
                "metadata": {},
                "source": [
                    "# OmniFrame AI — Enterprise Free Google Colab T4 OmniEngine Worker\n",
                    "\n",
                    "Run this notebook on a free **Google Colab T4 GPU** (`Runtime -> Change runtime type -> T4 GPU`) to spin up the native **OmniEngine** FastAPI + Diffusers inference server, complete with the **OmniVideoGenModel** PyTorch Mixture-of-Experts architecture and **TIES-Merging** engine, exposed over a secure public `trycloudflare.com` HTTPS tunnel.\n",
                    "\n",
                    "### Included Capabilities:\n",
                    "- **Native Diffusers Pipelines:** `Wan 2.2 (14B)`, `LTX-2.5`, `MiniMax-H3` with `enable_model_cpu_offload()` for Colab 15GB VRAM\n",
                    "- **PyTorch MoE Architecture:** `OmniVideoGenModel`, `OmniExpertRouter` (dynamic routing weights across 4 video diffusion experts), `LatentAdapter` (16ch/128ch/12ch -> 64ch), and `UnifiedDiTBlock`\n",
                    "- **TIES-Merging & SafeTensors:** In-memory TRIM-ELECT-MERGE across expert weights and live `.safetensors` binary serialization\n",
                    "- **Cinema Mastering:** 4K/60fps Lancaster upscale, RIFE temporal interpolation, and Last-Frame Continuity extraction\n",
                    "\n",
                    "When Cell 4 outputs your `https://xxxx.trycloudflare.com` URL, paste it into **OmniFrame AI -> Engine Settings -> Google Colab / Tunnel** and click **Test Connection**."
                ]
            },
            {
                "cell_type": "code",
                "execution_count": None,
                "metadata": {},
                "outputs": [],
                "source": [
                    "#@title 1. Check T4 GPU & Install OmniEngine Dependencies\n",
                    "!nvidia-smi\n",
                    "!pip install -q fastapi==0.115.8 uvicorn[standard]==0.34.0 pydantic==2.10.6 httpx==0.28.1 boto3==1.36.21 pillow==11.1.0 diffusers>=0.32.2 transformers>=4.48.0 accelerate>=1.3.0 safetensors>=0.5.0 sentencepiece>=0.2.0 imageio-ffmpeg>=0.6.0\n",
                    "!wget -q -O /usr/local/bin/cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 && chmod +x /usr/local/bin/cloudflared\n",
                    "print('✓ Dependencies and cloudflared binary successfully installed!')"
                ]
            },
            {
                "cell_type": "code",
                "execution_count": None,
                "metadata": {},
                "outputs": [],
                "source": [
                    "#@title 2. Write OmniVideoGenModel MoE Architecture (engine/omni_video_gen.py)\n",
                    "import os\n",
                    "os.makedirs('engine', exist_ok=True)\n",
                    "os.makedirs('weights', exist_ok=True)\n",
                    "with open('engine/omni_video_gen.py', 'w', encoding='utf-8') as f:\n",
                    "    f.write('''" + omni_gen.replace("\\", "\\\\").replace("'''", "\\'\\'\\'") + "''')\n",
                    "print('✓ Wrote engine/omni_video_gen.py')"
                ]
            },
            {
                "cell_type": "code",
                "execution_count": None,
                "metadata": {},
                "outputs": [],
                "source": [
                    "#@title 3. Write OmniEngine FastAPI Worker (engine/worker.py)\n",
                    "with open('engine/worker.py', 'w', encoding='utf-8') as f:\n",
                    "    f.write('''" + worker.replace("\\", "\\\\").replace("'''", "\\'\\'\\'") + "''')\n",
                    "print('✓ Wrote engine/worker.py')"
                ]
            },
            {
                "cell_type": "code",
                "execution_count": None,
                "metadata": {},
                "outputs": [],
                "source": [
                    "#@title 4. Start FastAPI on :8000 & Expose via cloudflared Tunnel\n",
                    "import re, subprocess, sys, time, urllib.request\n",
                    "\n",
                    "server = subprocess.Popen([sys.executable, '-m', 'uvicorn', 'engine.worker:app', '--host', '0.0.0.0', '--port', '8000'])\n",
                    "print('[OmniEngine] Waiting for FastAPI worker to report healthy...')\n",
                    "for i in range(40):\n",
                    "    try:\n",
                    "        with urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=2) as r:\n",
                    "            if r.status == 200:\n",
                    "                print('[OmniEngine] Worker healthy on :8000!', r.read().decode())\n",
                    "                break\n",
                    "    except Exception:\n",
                    "        time.sleep(0.5)\n",
                    "\n",
                    "print('[OmniEngine] Opening Cloudflare Quick Tunnel...')\n",
                    "tunnel = subprocess.Popen(\n",
                    "    ['cloudflared', 'tunnel', '--no-autoupdate', '--url', 'http://localhost:8000', '--output', 'json'],\n",
                    "    stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1\n",
                    ")\n",
                    "url_re = re.compile(r'https://[a-zA-Z0-9-]+\\.trycloudflare\\.com')\n",
                    "printed = False\n",
                    "for line in tunnel.stdout:\n",
                    "    m = url_re.search(line)\n",
                    "    if m and not printed:\n",
                    "        printed = True\n",
                    "        print('\\n' + '=' * 72)\n",
                    "        print('  OMNIENGINE COLAB WORKER LIVE!')\n",
                    "        print('  Paste this URL into Engine Settings -> Google Colab / Tunnel:')\n",
                    "        print(f'\\n  {m.group(0)}\\n')\n",
                    "        print('=' * 72 + '\\n', flush=True)\n"
                ]
            }
        ],
        "metadata": {
            "accelerator": "GPU",
            "colab": {
                "gpuType": "T4",
                "provenance": []
            },
            "kernelspec": {
                "display_name": "Python 3",
                "name": "python3"
            },
            "language_info": {
                "name": "python"
            }
        },
        "nbformat": 4,
        "nbformat_minor": 5
    }

    Path("colab_worker.ipynb").write_text(json.dumps(notebook, indent=1), encoding="utf-8")
    print("✓ Successfully generated colab_worker.ipynb")

if __name__ == "__main__":
    generate_colab_notebook()

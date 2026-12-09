#!/usr/bin/env python3
"""
OmniEngine Free Google Colab T4 / Tunnel Launcher
1. Installs FastAPI + PyTorch/Diffusers dependencies (when missing)
2. Downloads official `cloudflared` binary
3. Starts OmniEngine FastAPI server (`engine.worker:app`) on port 8000
4. Opens `cloudflared tunnel --url http://localhost:8000 --output json`
5. Prints the live `https://xxxx.trycloudflare.com` URL ready to paste into OmniFrame AI
"""

from __future__ import annotations

import json
import os
import platform
import re
import shutil
import signal
import stat
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
CLOUDFLARED_URL = (
    "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64"
)
TRYCLOUDFLARE_RE = re.compile(r"https://[a-zA-Z0-9-]+\.trycloudflare\.com")


def ensure_dependencies() -> None:
    req_file = ROOT_DIR / "engine" / "requirements.txt"
    try:
        import fastapi  # noqa: F401
        import uvicorn  # noqa: F401
        import diffusers  # noqa: F401
        print("[OmniEngine] Core Python dependencies already available.")
    except ImportError:
        print("[OmniEngine] Installing worker dependencies...")
        if req_file.exists():
            subprocess.check_call(
                [sys.executable, "-m", "pip", "install", "-q", "-r", str(req_file)]
            )
        else:
            subprocess.check_call(
                [
                    sys.executable,
                    "-m",
                    "pip",
                    "install",
                    "-q",
                    "fastapi==0.115.8",
                    "uvicorn[standard]==0.34.0",
                    "pydantic==2.10.6",
                    "httpx==0.28.1",
                    "boto3==1.36.21",
                    "pillow==11.1.0",
                    "diffusers>=0.32.2",
                    "transformers>=4.48.0",
                    "accelerate>=1.3.0",
                    "safetensors>=0.5.0",
                    "sentencepiece>=0.2.0",
                    "imageio-ffmpeg>=0.6.0",
                ]
            )


def ensure_cloudflared() -> str:
    existing = shutil.which("cloudflared")
    if existing:
        return existing

    arch = platform.machine().lower()
    if arch not in ("x86_64", "amd64"):
        raise RuntimeError(
            f"Unsupported architecture '{arch}' for prebuilt cloudflared-linux-amd64 binary."
        )

    target_dir = Path("/usr/local/bin") if os.access("/usr/local/bin", os.W_OK) else Path("/tmp")
    binary_path = target_dir / "cloudflared"
    if not binary_path.exists():
        print(f"[OmniEngine] Downloading cloudflared to {binary_path}...")
        urllib.request.urlretrieve(CLOUDFLARED_URL, binary_path)
        binary_path.chmod(binary_path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    return str(binary_path)


def wait_for_uvicorn_health(port: int = 8000, timeout_sec: float = 25.0) -> None:
    deadline = time.time() + timeout_sec
    url = f"http://127.0.0.1:{port}/health"
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2.0) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8"))
                    print(
                        f"[OmniEngine] Worker ready on :{port} | "
                        f"CUDA={data.get('cuda_available')} | GPU={data.get('gpu_name') or 'CPU'}"
                    )
                    return
        except Exception:
            time.sleep(0.5)
    raise RuntimeError(f"OmniEngine FastAPI server did not become healthy on port {port}.")


def extract_tunnel_url(line: str) -> str | None:
    line = line.strip()
    if not line:
        return None
    if line.startswith("{"):
        try:
            payload = json.loads(line)
            for key in ("url", "message", "msg"):
                val = payload.get(key)
                if isinstance(val, str):
                    m = TRYCLOUDFLARE_RE.search(val)
                    if m:
                        return m.group(0)
        except json.JSONDecodeError:
            pass
    m = TRYCLOUDFLARE_RE.search(line)
    return m.group(0) if m else None


def main() -> None:
    ensure_dependencies()
    cloudflared_bin = ensure_cloudflared()

    env = os.environ.copy()
    env["PYTHONPATH"] = f"{ROOT_DIR}{os.pathsep}{env.get('PYTHONPATH', '')}".rstrip(os.pathsep)

    print("[OmniEngine] Starting FastAPI inference server on http://0.0.0.0:8000 ...")
    server_proc = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "engine.worker:app",
            "--host",
            "0.0.0.0",
            "--port",
            "8000",
        ],
        cwd=str(ROOT_DIR),
        env=env,
    )

    tunnel_proc: subprocess.Popen[str] | None = None

    def shutdown(_signum: int, _frame: object) -> None:
        if tunnel_proc and tunnel_proc.poll() is None:
            tunnel_proc.terminate()
        if server_proc.poll() is None:
            server_proc.terminate()
        sys.exit(0)

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    try:
        wait_for_uvicorn_health(8000)
        print("[OmniEngine] Opening Cloudflare Quick Tunnel (cloudflared --output json)...")
        tunnel_proc = subprocess.Popen(
            [
                cloudflared_bin,
                "tunnel",
                "--no-autoupdate",
                "--url",
                "http://localhost:8000",
                "--output",
                "json",
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )

        printed_banner = False
        assert tunnel_proc.stdout is not None
        for raw_line in tunnel_proc.stdout:
            tunnel_url = extract_tunnel_url(raw_line)
            if tunnel_url and not printed_banner:
                printed_banner = True
                print("\n" + "=" * 72)
                print("  OMNIENGINE COLAB WORKER LIVE!")
                print(f"  Paste this URL into Engine Settings -> Google Colab / Tunnel:")
                print(f"\n  {tunnel_url}\n")
                print("=" * 72 + "\n", flush=True)

        tunnel_proc.wait()
    finally:
        if tunnel_proc and tunnel_proc.poll() is None:
            tunnel_proc.terminate()
        if server_proc.poll() is None:
            server_proc.terminate()


if __name__ == "__main__":
    main()

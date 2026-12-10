from __future__ import annotations

import asyncio
import hmac
import os
import shutil
import socket
import tempfile
import time
import uuid
from pathlib import Path
from typing import Any

import psutil
from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

APP_DIR = Path(os.environ.get("NEXUS_WORKER_DIR", "/opt/nexus-worker")).resolve()
RENDER_DIR = (APP_DIR / "renders").resolve()
RENDER_DIR.mkdir(parents=True, exist_ok=True)
API_KEY = os.environ.get("NEXUS_API_KEY", "")
STARTED = time.monotonic()
QUEUE: asyncio.Queue[str] = asyncio.Queue()

app = FastAPI(title="NEXUS OmniEngine OCI Worker", version="1.0.0")


class PredictRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=4000)
    negative_prompt: str = Field(default="blurry, watermark", max_length=1000)
    duration_sec: float = Field(default=5, ge=1, le=15)
    width: int = Field(default=768, ge=320, le=1280)
    height: int = Field(default=432, ge=240, le=720)
    fps: int = Field(default=24, ge=12, le=30)
    seed: int | None = None
    job_id: str | None = Field(default=None, max_length=100)
    agent: str = Field(default="video", max_length=32)


def authorize(authorization: str | None) -> None:
    if not API_KEY:
        return
    supplied = authorization.removeprefix("Bearer ") if authorization else ""
    if not hmac.compare_digest(supplied, API_KEY):
        raise HTTPException(status_code=401, detail="Invalid worker credentials")


def safe_job_id(value: str | None) -> str:
    candidate = value or f"nexus-{uuid.uuid4().hex}"
    if len(candidate) > 100 or not all(c.isalnum() or c in "-_" for c in candidate):
        raise HTTPException(status_code=400, detail="Invalid job_id")
    return candidate


def create_storyboard_video(request: PredictRequest, job_id: str) -> Path:
    """Render a deterministic, low-memory kinetic storyboard when no diffusion runtime is installed."""
    try:
        from PIL import Image, ImageDraw, ImageFont
        from moviepy import ImageClip
    except ImportError as exc:
        raise RuntimeError("MoviePy 2.x and Pillow must be installed") from exc

    width, height = request.width, request.height
    image = Image.new("RGB", (width, height), (4, 8, 15))
    draw = ImageDraw.Draw(image)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", max(16, width // 30))
    except OSError:
        font = ImageFont.load_default()
    draw.rectangle((0, 0, width, max(5, height // 90)), fill=(0, 240, 255))
    draw.text((int(width * 0.06), int(height * 0.15)), "NEXUS X  /  OCI STORYBOARD", font=font, fill=(0, 240, 255))
    text = request.prompt.strip()
    max_chars = max(18, width // max(9, width // 30))
    words, lines, line = text.split(), [], ""
    for word in words:
        if len(line) + len(word) + 1 > max_chars:
            lines.append(line)
            line = word
        else:
            line = f"{line} {word}".strip()
    if line:
        lines.append(line)
    y = int(height * 0.35)
    for caption in lines[:8]:
        draw.text((int(width * 0.06), y), caption, font=font, fill=(235, 246, 250))
        y += max(24, height // 11)
    target = (RENDER_DIR / f"{job_id}.mp4").resolve()
    if target.parent != RENDER_DIR:
        raise RuntimeError("Invalid output path")
    with ImageClip(image).with_duration(request.duration_sec).with_fps(request.fps) as clip:
        clip.write_videofile(str(target), codec="libx264", audio=False, logger=None, preset="ultrafast", threads=1)
    return target


@app.get("/health")
async def health() -> dict[str, Any]:
    mem = psutil.virtual_memory()
    disk = psutil.disk_usage(str(APP_DIR))
    return {
        "status": "ok",
        "engine": "nexus-oci-worker",
        "architecture": os.uname().machine,
        "hostname": socket.gethostname(),
        "uptime_seconds": round(time.monotonic() - STARTED, 1),
        "cpu": {"percent": psutil.cpu_percent(interval=None), "logical_count": psutil.cpu_count()},
        "ram": {"total_bytes": mem.total, "available_bytes": mem.available, "percent": mem.percent},
        "disk": {"total_bytes": disk.total, "free_bytes": disk.free, "percent": disk.percent},
        "queue": {"pending": QUEUE.qsize(), "active": 0},
        "cuda_available": False,
        "gpu_name": None,
        "renderer": "MoviePy 2.x CPU kinetic storyboard",
    }


@app.post("/predict")
async def predict(body: PredictRequest, authorization: str | None = Header(default=None)) -> dict[str, Any]:
    authorize(authorization)
    job_id = safe_job_id(body.job_id)
    await QUEUE.put(job_id)
    try:
        # CPU-bound MoviePy encoding should not block health checks or other ASGI tasks.
        output = await asyncio.to_thread(create_storyboard_video, body, job_id)
        return {"status": "ok", "job_id": job_id, "provider": "moviepy-kinetic-storyboard", "video_url": f"/renders/{output.name}", "output_url": f"/renders/{output.name}"}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Local render failed: {exc}") from exc
    finally:
        QUEUE.get_nowait()
        QUEUE.task_done()


@app.get("/renders/{filename}")
async def render_file(filename: str, authorization: str | None = Header(default=None)) -> FileResponse:
    authorize(authorization)
    if Path(filename).name != filename or not filename.endswith(".mp4"):
        raise HTTPException(status_code=400, detail="Invalid render name")
    target = (RENDER_DIR / filename).resolve()
    if target.parent != RENDER_DIR or not target.is_file():
        raise HTTPException(status_code=404, detail="Render not found")
    return FileResponse(target, media_type="video/mp4", filename=filename)


@app.websocket("/ws/health")
async def websocket_health(websocket) -> None:
    # Lightweight telemetry channel for clients that want an active connection; no generation is started here.
    await websocket.accept()
    try:
        while True:
            await websocket.send_json(await health())
            await asyncio.sleep(5)
    except Exception:
        await websocket.close()


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("worker_server:app", host="127.0.0.1", port=8000, workers=1)

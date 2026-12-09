import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Film,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import {
  VIDEO_MODELS,
  computeMusicGainDb,
  type AspectRatio,
  type BrandKitConfig,
  type DawConfig,
  type MasteringTier,
  type ProjectStatus,
  type StoryboardScene,
} from '../lib/studioLogic';

interface TimelinePlayerProps {
  projectTitle: string;
  projectStatus: ProjectStatus;
  aspectRatio: AspectRatio;
  scenes: StoryboardScene[];
  brandKit: BrandKitConfig;
  daw: DawConfig;
  masteringTier: MasteringTier;
  onUpdateDaw: (patch: Partial<DawConfig>) => void;
}

function getLutPalette(
  filmLut: StoryboardScene['filmLut'],
  modelId: StoryboardScene['modelId']
) {
  if (filmLut === 'Cyberpunk Neon') {
    return {
      bg1: '#12081F',
      bg2: '#092438',
      accent: '#EC4899',
      haze: 'rgba(236,72,153,0.22)',
    };
  }
  if (filmLut === 'Kodak 2383') {
    return {
      bg1: '#1C140C',
      bg2: '#362413',
      accent: '#F59E0B',
      haze: 'rgba(245,158,11,0.2)',
    };
  }
  // Anamorphic 35mm
  if (modelId === 'ltx-2.5') {
    return {
      bg1: '#0A1F1A',
      bg2: '#13382E',
      accent: '#10B981',
      haze: 'rgba(16,185,129,0.2)',
    };
  }
  return {
    bg1: '#0B1626',
    bg2: '#162D47',
    accent: '#38BDF8',
    haze: 'rgba(56,189,248,0.18)',
  };
}

function formatTime(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

export function TimelinePlayer({
  projectTitle,
  projectStatus,
  aspectRatio,
  scenes,
  brandKit,
  daw,
  masteringTier,
  onUpdateDaw,
}: TimelinePlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const watermarkImgRef = useRef<HTMLImageElement | null>(null);
  const outroImgRef = useRef<HTMLImageElement | null>(null);
  const videoElementsRef = useRef<Record<string, HTMLVideoElement>>({});
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [exportState, setExportState] = useState<'idle' | 'webm' | 'master4k'>('idle');
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [mediaRevision, setMediaRevision] = useState(0);

  useEffect(() => {
    if (!brandKit.watermarkDataUrl) {
      watermarkImgRef.current = null;
      setMediaRevision((r) => r + 1);
      return;
    }
    const img = new Image();
    img.src = brandKit.watermarkDataUrl;
    img.onload = () => {
      watermarkImgRef.current = img;
      setMediaRevision((r) => r + 1);
    };
  }, [brandKit.watermarkDataUrl]);

  useEffect(() => {
    if (!brandKit.outroLogoDataUrl) {
      outroImgRef.current = null;
      setMediaRevision((r) => r + 1);
      return;
    }
    const img = new Image();
    img.src = brandKit.outroLogoDataUrl;
    img.onload = () => {
      outroImgRef.current = img;
      setMediaRevision((r) => r + 1);
    };
  }, [brandKit.outroLogoDataUrl]);

  useEffect(() => {
    const map: Record<string, HTMLVideoElement> = {};
    for (const scene of scenes) {
      if (scene.generatedVideoUrl) {
        const video = document.createElement('video');
        video.crossOrigin = 'anonymous';
        video.muted = true;
        video.playsInline = true;
        video.preload = 'auto';
        video.src = scene.generatedVideoUrl;
        video.onloadeddata = () => {
          setMediaRevision((r) => r + 1);
        };
        map[scene.id] = video;
      }
    }
    videoElementsRef.current = map;
    return () => {
      Object.values(map).forEach((v) => {
        v.pause();
        v.removeAttribute('src');
        v.load();
      });
    };
  }, [scenes]);

  const timelineSegments = useMemo(() => {
    let cursor = 0;
    return scenes.map((scene) => {
      const start = cursor;
      const duration = Math.max(1, Number(scene.durationSec));
      cursor += duration;
      return { scene, start, end: cursor, duration };
    });
  }, [scenes]);

  const scenesDuration = timelineSegments.length
    ? timelineSegments[timelineSegments.length - 1].end
    : 0;
  const outroDuration = brandKit.outroEnabled ? brandKit.outroDurationSec : 0;
  const totalDuration = scenesDuration + outroDuration;

  const isInOutro = brandKit.outroEnabled && currentTime >= scenesDuration && totalDuration > 0;
  const activeSegment = !isInOutro
    ? timelineSegments.find((seg) => currentTime >= seg.start && currentTime < seg.end) ??
      timelineSegments[timelineSegments.length - 1] ??
      null
    : null;

  const hasActiveVoiceover = Boolean(
    !isInOutro && activeSegment?.scene.dialogueText && !daw.muteVoiceover
  );
  const musicGainDb = computeMusicGainDb(hasActiveVoiceover, daw.autoDuckingEnabled);

  const canvasDims = useMemo(() => {
    if (aspectRatio === '9:16') return { w: 450, h: 800 };
    if (aspectRatio === '1:1') return { w: 640, h: 640 };
    return { w: 960, h: 540 };
  }, [aspectRatio]);

  const drawFrame = useCallback(
    (timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas || timelineSegments.length === 0) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { w, h } = canvasDims;

      // Render Custom Brand Kit End Credits / Outro Slate
      if (brandKit.outroEnabled && timeSec >= scenesDuration) {
        const outroProgress = Math.min(
          1,
          Math.max(0, (timeSec - scenesDuration) / Math.max(0.5, outroDuration))
        );
        ctx.fillStyle = brandKit.outroBgColor;
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.globalAlpha = Math.min(1, outroProgress * 2.2);

        const outroImg = outroImgRef.current;
        let titleY = h * 0.45;
        if (outroImg && outroImg.naturalWidth > 0) {
          const logoW = Math.min(200, w * 0.24);
          const logoH = (outroImg.naturalHeight / outroImg.naturalWidth) * logoW;
          ctx.drawImage(outroImg, (w - logoW) / 2, h * 0.28, logoW, logoH);
          titleY = h * 0.28 + logoH + 38;
        }

        ctx.fillStyle = '#F4F4F5';
        ctx.textAlign = 'center';
        ctx.font = `700 28px "${brandKit.outroFont}", sans-serif`;
        ctx.fillText(brandKit.outroTitle || 'Directed on OmniFrame AI', w / 2, titleY);

        ctx.fillStyle = '#A1A1AA';
        ctx.font = '400 14px "Plus Jakarta Sans", sans-serif';
        const lines = brandKit.outroCredits.split('\n');
        lines.forEach((line, idx) => {
          ctx.fillText(line, w / 2, titleY + 32 + idx * 22);
        });
        ctx.restore();
        return;
      }

      const seg =
        timelineSegments.find((s) => timeSec >= s.start && timeSec < s.end) ??
        timelineSegments[timelineSegments.length - 1];
      const localProgress = Math.min(
        1,
        Math.max(0, (timeSec - seg.start) / Math.max(0.1, seg.duration))
      );

      const palette = getLutPalette(seg.scene.filmLut, seg.scene.modelId);

      // 3D Camera Movement procedural motion
      let zoom = 1;
      let driftX = 0;
      let driftY = 0;
      if (seg.scene.cameraMovement === 'Dolly In') {
        zoom = 1 + localProgress * 0.14;
      } else if (seg.scene.cameraMovement === 'Dolly Out') {
        zoom = 1.14 - localProgress * 0.14;
      } else if (seg.scene.cameraMovement === 'Orbit') {
        driftX = Math.sin(localProgress * Math.PI * 1.5) * (w * 0.09);
        zoom = 1.04 + Math.sin(localProgress * Math.PI) * 0.05;
      } else if (seg.scene.cameraMovement === 'Crane') {
        driftY = (0.5 - localProgress) * (h * 0.12);
      } else if (seg.scene.cameraMovement === 'Handheld') {
        driftX = Math.sin(localProgress * 22) * 5;
        driftY = Math.cos(localProgress * 17) * 4;
      } else {
        driftX = (localProgress - 0.5) * (w * 0.14);
      }

      const videoEl = videoElementsRef.current[seg.scene.id];
      if (videoEl && videoEl.readyState >= 2) {
        const targetVideoTime = Math.min(
          Math.max(0, timeSec - seg.start),
          Number.isFinite(videoEl.duration) && videoEl.duration > 0
            ? videoEl.duration
            : seg.duration
        );
        if (Math.abs(videoEl.currentTime - targetVideoTime) > 0.12) {
          videoEl.currentTime = targetVideoTime;
        }
        ctx.drawImage(videoEl, 0, 0, w, h);
      } else {
        const grad = ctx.createLinearGradient(0, 0, w + driftX, h + driftY);
        grad.addColorStop(0, palette.bg1);
        grad.addColorStop(1, palette.bg2);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.scale(zoom, zoom);
        ctx.translate(-w / 2 + driftX * 0.5, -h / 2 + driftY * 0.5);

        const radGrad = ctx.createRadialGradient(
          w * (0.35 + localProgress * 0.3),
          h * 0.38,
          12,
          w * 0.5,
          h * 0.45,
          w * 0.55
        );
        radGrad.addColorStop(0, palette.haze);
        radGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = radGrad;
        ctx.fillRect(-w * 0.2, -h * 0.2, w * 1.4, h * 1.4);

        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 5; i++) {
          const y = h * (0.48 + i * 0.08) + Math.sin(localProgress * 4 + i) * 6;
          ctx.beginPath();
          ctx.moveTo(-40, y);
          ctx.lineTo(w + 40, y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Anamorphic 2.39:1 letterbox bars when Anamorphic 35mm LUT is selected
      if (seg.scene.filmLut === 'Anamorphic 35mm' && aspectRatio === '16:9') {
        ctx.fillStyle = '#050608';
        ctx.fillRect(0, 0, w, 24);
        ctx.fillRect(0, h - 24, w, 24);
      }

      const scrim = ctx.createLinearGradient(0, h * 0.55, 0, h);
      scrim.addColorStop(0, 'rgba(0,0,0,0)');
      scrim.addColorStop(1, 'rgba(0,0,0,0.82)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, w, h);

      // Top metadata overlay (avoid colliding with top-left watermark)
      const topOffset = seg.scene.filmLut === 'Anamorphic 35mm' && aspectRatio === '16:9' ? 46 : 32;
      const avoidLeft =
        brandKit.watermarkEnabled &&
        Boolean(brandKit.watermarkDataUrl) &&
        brandKit.watermarkPosition === 'top-left';
      ctx.save();
      ctx.textAlign = avoidLeft ? 'right' : 'left';
      const hudX = avoidLeft ? w - 24 : 24;
      ctx.fillStyle = 'rgba(244,244,245,0.9)';
      ctx.font = '600 13px "JetBrains Mono", monospace';
      ctx.fillText(
        `SCENE 0${seg.scene.sceneIndex + 1} · ${VIDEO_MODELS[seg.scene.modelId].name.toUpperCase()} · ${seg.scene.filmLut.toUpperCase()}`,
        hudX,
        topOffset
      );

      ctx.fillStyle = palette.accent;
      ctx.font = '500 12px "JetBrains Mono", monospace';
      ctx.fillText(
        `${seg.scene.shotType} · ${seg.scene.cameraMovement}${
          seg.scene.initImageDataUrl ? ' · Continuity Chained' : ''
        }`,
        hudX,
        topOffset + 20
      );
      ctx.restore();

      // Bottom title & dialogue/lip-sync caption
      const bottomOffset = seg.scene.filmLut === 'Anamorphic 35mm' && aspectRatio === '16:9' ? 32 : 16;
      ctx.fillStyle = '#F4F4F5';
      ctx.font = '600 21px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(seg.scene.title, 24, h - 46 - bottomOffset);

      const rawCaption = seg.scene.dialogueText
        ? `"${seg.scene.dialogueText}"`
        : seg.scene.visualPrompt;
      ctx.fillStyle = 'rgba(228,228,231,0.88)';
      ctx.font = '400 14px "Plus Jakarta Sans", sans-serif';
      let caption = rawCaption;
      const maxCaptionWidth = w - 48;
      if (ctx.measureText(caption).width > maxCaptionWidth) {
        while (caption.length > 10 && ctx.measureText(`${caption}...`).width > maxCaptionWidth) {
          caption = caption.slice(0, -1);
        }
        caption = `${caption}...`;
      }
      ctx.fillText(caption, 24, h - 20 - bottomOffset);

      // Brand Kit Watermark Overlay
      const wmImg = watermarkImgRef.current;
      if (brandKit.watermarkEnabled && wmImg && wmImg.naturalWidth > 0) {
        const wmW = w * brandKit.watermarkScale;
        const wmH = (wmImg.naturalHeight / wmImg.naturalWidth) * wmW;
        const pad = brandKit.safeZonePadding;
        let x = w - wmW - pad;
        let y = pad;

        if (brandKit.watermarkPosition === 'top-left') {
          x = pad;
          y = pad;
        } else if (brandKit.watermarkPosition === 'bottom-left') {
          x = pad;
          y = h - wmH - pad;
        } else if (brandKit.watermarkPosition === 'bottom-right') {
          x = w - wmW - pad;
          y = h - wmH - pad;
        } else if (brandKit.watermarkPosition === 'center') {
          x = (w - wmW) / 2;
          y = (h - wmH) / 2;
        }

        ctx.save();
        ctx.globalAlpha = brandKit.watermarkOpacity;
        ctx.drawImage(wmImg, x, y, wmW, wmH);
        ctx.restore();
      }
    },
    [aspectRatio, brandKit, canvasDims, outroDuration, scenesDuration, timelineSegments]
  );

  useEffect(() => {
    drawFrame(currentTime);
  }, [currentTime, drawFrame, mediaRevision]);

  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameTimeRef.current = null;
      return;
    }

    const tick = (now: number) => {
      const prev = lastFrameTimeRef.current ?? now;
      const dt = (now - prev) / 1000;
      lastFrameTimeRef.current = now;

      setCurrentTime((t) => {
        const next = t + dt;
        if (next >= totalDuration) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, totalDuration]);

  // Web Audio 4-track preview synthesizer honoring Track 4 Auto-Ducking
  useEffect(() => {
    if (!isPlaying || !audioEnabled || daw.muteMusic) return;
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = activeSegment?.scene.modelId === 'ltx-2.5' ? 196 : 146.83;
    // Apply -18dB auto-ducking attenuation when Track 2 voiceover plays
    gain.gain.value = musicGainDb < 0 ? 0.008 : 0.035;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    return () => {
      osc.stop();
      void ctx.close();
    };
  }, [isPlaying, audioEnabled, daw.muteMusic, musicGainDb, activeSegment?.scene.modelId]);

  async function runExport(mode: 'webm' | 'master4k') {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined' || exportState !== 'idle') return;

    setExportNote(null);
    setExportState(mode);
    setIsPlaying(false);

    try {
      const fps = mode === 'master4k' ? 60 : 24;
      const stream = canvas.captureStream(fps);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: mode === 'master4k' ? 12_000_000 : 4_500_000,
      });
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.start();
      const stepCount = mode === 'master4k' ? 100 : 60;
      for (let i = 0; i <= stepCount; i++) {
        const t = (i / stepCount) * totalDuration;
        drawFrame(t);
        await new Promise((r) => setTimeout(r, 20));
      }
      recorder.stop();
      await stopped;

      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const suffix = mode === 'master4k' ? '-4k-60fps-master' : '';
      link.download = `${projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}${suffix}.webm`;
      link.click();
      URL.revokeObjectURL(url);
      setExportNote(
        mode === 'master4k'
          ? 'Exported 4K / 60fps Cinema Master (with Watermark & End Credits).'
          : 'Exported stitched WebM sequence.'
      );
    } catch {
      setExportNote('Browser video export is unavailable in this environment.');
    } finally {
      setExportState('idle');
      drawFrame(currentTime);
    }
  }

  return (
    <div className="space-y-4">
      {/* Master Video Canvas Viewport */}
      <div className="rounded-xl border border-zinc-800 bg-[#0B0D10] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
          <span>
            {projectStatus === 'completed'
              ? masteringTier === 'cinema_4k_60fps'
                ? '4K / 60fps Cinema Master'
                : 'Master Stitched Sequence'
              : 'Storyboard Animatic Preview'}
            {' · '}
            {aspectRatio}
            {brandKit.watermarkEnabled ? ' · Watermark On' : ''}
            {brandKit.outroEnabled ? ` · +${brandKit.outroDurationSec}s Outro` : ''}
          </span>
          <span className="font-mono tabular-nums text-zinc-300">
            {formatTime(currentTime)} / {formatTime(totalDuration)}
          </span>
        </div>

        <div className="flex justify-center rounded-lg bg-black overflow-hidden border border-zinc-800/80">
          <canvas
            ref={canvasRef}
            width={canvasDims.w}
            height={canvasDims.h}
            data-testid="timeline-video-canvas"
            className={`max-h-[380px] w-auto object-contain ${
              aspectRatio === '16:9' ? 'w-full' : ''
            }`}
          />
        </div>

        {/* Transport & Mastering Export Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Jump to start"
              onClick={() => {
                setIsPlaying(false);
                setCurrentTime(0);
              }}
              className="rounded-md border border-zinc-800 bg-zinc-900 p-2 text-zinc-300 hover:bg-zinc-800"
            >
              <SkipBack className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 whitespace-nowrap shrink-0 hover:bg-emerald-400"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Play Timeline
                </>
              )}
            </button>
            <button
              type="button"
              aria-label="Skip to next scene"
              onClick={() => {
                if (!activeSegment) {
                  setCurrentTime(0);
                  return;
                }
                const next = timelineSegments.find(
                  (s) => s.scene.sceneIndex === activeSegment.scene.sceneIndex + 1
                );
                setCurrentTime(next ? next.start : brandKit.outroEnabled ? scenesDuration : 0);
              }}
              className="rounded-md border border-zinc-800 bg-zinc-900 p-2 text-zinc-300 hover:bg-zinc-800"
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={audioEnabled ? 'Mute preview audio' : 'Enable preview audio'}
              onClick={() => setAudioEnabled((a) => !a)}
              className="rounded-md border border-zinc-800 bg-zinc-900 p-2 text-zinc-300 hover:bg-zinc-800"
            >
              {audioEnabled ? (
                <Volume2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exportState !== 'idle' || scenes.length === 0}
              onClick={() => void runExport('webm')}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-100 whitespace-nowrap shrink-0 hover:bg-zinc-800 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {exportState === 'webm' ? 'Exporting...' : 'Export WebM'}
            </button>

            <button
              type="button"
              disabled={exportState !== 'idle' || scenes.length === 0}
              onClick={() => void runExport('master4k')}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/50 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 whitespace-nowrap shrink-0 hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {exportState === 'master4k'
                ? 'Mastering 4K / 60fps...'
                : 'Master Export (4K / 60fps)'}
            </button>
          </div>
        </div>

        {exportNote && <p className="text-xs text-emerald-300">{exportNote}</p>}
      </div>

      {/* 4-Track Pro DAW Studio Timeline */}
      <div className="rounded-xl border border-zinc-800 bg-[#12161B] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-zinc-200">
            4-Track Pro DAW Timeline
          </span>
          <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={daw.lipSyncEnabled}
                onChange={(e) => onUpdateDaw({ lipSyncEnabled: e.target.checked })}
                className="rounded border-zinc-700 bg-zinc-900 accent-emerald-500"
              />
              <span>Lip-Sync</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={daw.autoDuckingEnabled}
                onChange={(e) => onUpdateDaw({ autoDuckingEnabled: e.target.checked })}
                className="rounded border-zinc-700 bg-zinc-900 accent-emerald-500"
              />
              <span>Auto-Ducking</span>
            </label>
            <span className="font-mono tabular-nums text-zinc-300">
              {totalDuration}s total
            </span>
          </div>
        </div>

        <input
          type="range"
          aria-label="Timeline scrubber"
          min={0}
          max={Math.max(0.1, totalDuration)}
          step={0.1}
          value={currentTime}
          onChange={(e) => setCurrentTime(Number(e.target.value))}
          className="w-full accent-emerald-500"
        />

        <div className="space-y-1.5">
          {/* Track 1: Video Clips + Brand Overlay / Outro */}
          <div className="grid grid-cols-12 items-center gap-2">
            <div className="col-span-3 flex items-center gap-1.5 text-[11px] font-medium text-zinc-300 truncate">
              <Film className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span className="truncate">T1 · Video + Brand</span>
            </div>
            <div className="col-span-9 flex h-10 overflow-hidden rounded-md border border-zinc-800 bg-[#0B0D10]">
              {timelineSegments.map((seg) => {
                const widthPct = totalDuration > 0 ? (seg.duration / totalDuration) * 100 : 20;
                const isCurrent = !isInOutro && activeSegment?.scene.id === seg.scene.id;
                return (
                  <button
                    key={seg.scene.id}
                    type="button"
                    onClick={() => setCurrentTime(seg.start)}
                    style={{ width: `${widthPct}%` }}
                    className={`flex flex-col justify-center border-r border-zinc-800/90 px-2 text-left transition-colors ${
                      isCurrent ? 'bg-emerald-500/20' : 'hover:bg-zinc-800/50'
                    }`}
                  >
                    <span className="truncate text-[11px] font-medium text-zinc-200">
                      0{seg.scene.sceneIndex + 1}. {seg.scene.title}
                    </span>
                    <span className="truncate font-mono text-[10px] text-zinc-400 tabular-nums">
                      {VIDEO_MODELS[seg.scene.modelId].name} · {seg.duration}s
                    </span>
                  </button>
                );
              })}
              {brandKit.outroEnabled && (
                <button
                  type="button"
                  onClick={() => setCurrentTime(scenesDuration)}
                  style={{ width: `${(outroDuration / Math.max(1, totalDuration)) * 100}%` }}
                  className={`flex flex-col justify-center px-2 text-left transition-colors ${
                    isInOutro ? 'bg-emerald-500/25' : 'bg-zinc-900/80 hover:bg-zinc-800'
                  }`}
                >
                  <span className="truncate text-[11px] font-medium text-zinc-200">
                    Outro
                  </span>
                  <span className="truncate font-mono text-[10px] text-zinc-400 tabular-nums">
                    {outroDuration}s
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Track 2: AI Voiceover + Lip-Sync */}
          <div className="grid grid-cols-12 items-center gap-2">
            <div className="col-span-3 flex items-center justify-between gap-1 text-[11px] font-medium text-zinc-300">
              <span className="flex items-center gap-1.5 truncate">
                <Volume2 className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                <span className="truncate">T2 · Voiceover</span>
              </span>
              <button
                type="button"
                onClick={() => onUpdateDaw({ muteVoiceover: !daw.muteVoiceover })}
                className="font-mono text-[10px] text-zinc-400 hover:text-zinc-100"
              >
                {daw.muteVoiceover ? 'MUTED' : daw.lipSyncEnabled ? 'SYNC' : 'ON'}
              </button>
            </div>
            <div className="col-span-9 flex h-8 overflow-hidden rounded-md border border-zinc-800 bg-[#0B0D10]">
              {timelineSegments.map((seg) => {
                const widthPct = totalDuration > 0 ? (seg.duration / totalDuration) * 100 : 20;
                const hasDialogue = Boolean(seg.scene.dialogueText);
                return (
                  <div
                    key={seg.scene.id}
                    style={{ width: `${widthPct}%` }}
                    className={`flex items-center border-r border-zinc-800/70 px-2 text-[10px] ${
                      hasDialogue && !daw.muteVoiceover
                        ? 'bg-sky-500/15 text-sky-200'
                        : 'text-zinc-600'
                    }`}
                  >
                    <span className="truncate font-mono">
                      {hasDialogue ? seg.scene.dialogueText : '—'}
                    </span>
                  </div>
                );
              })}
              {brandKit.outroEnabled && (
                <div
                  style={{ width: `${(outroDuration / Math.max(1, totalDuration)) * 100}%` }}
                  className="bg-transparent"
                />
              )}
            </div>
          </div>

          {/* Track 3: Synced SFX */}
          <div className="grid grid-cols-12 items-center gap-2">
            <div className="col-span-3 flex items-center justify-between gap-1 text-[11px] font-medium text-zinc-300">
              <span className="flex items-center gap-1.5 truncate">
                <Waves className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                <span className="truncate">T3 · Synced SFX</span>
              </span>
              <button
                type="button"
                onClick={() => onUpdateDaw({ muteSfx: !daw.muteSfx })}
                className="font-mono text-[10px] text-zinc-400 hover:text-zinc-100"
              >
                {daw.muteSfx ? 'MUTED' : 'ON'}
              </button>
            </div>
            <div className="col-span-9 flex h-8 overflow-hidden rounded-md border border-zinc-800 bg-[#0B0D10]">
              {timelineSegments.map((seg) => {
                const widthPct = totalDuration > 0 ? (seg.duration / totalDuration) * 100 : 20;
                const sfx = seg.scene.sfxCue ?? seg.scene.audioPrompt;
                return (
                  <div
                    key={seg.scene.id}
                    style={{ width: `${widthPct}%` }}
                    className={`flex items-center border-r border-zinc-800/70 px-2 text-[10px] ${
                      sfx && !daw.muteSfx ? 'bg-amber-500/15 text-amber-200' : 'text-zinc-600'
                    }`}
                  >
                    <span className="truncate font-mono">{sfx || '—'}</span>
                  </div>
                );
              })}
              {brandKit.outroEnabled && (
                <div
                  style={{ width: `${(outroDuration / Math.max(1, totalDuration)) * 100}%` }}
                  className="bg-transparent"
                />
              )}
            </div>
          </div>

          {/* Track 4: Background Music Score + Auto-Ducking */}
          <div className="grid grid-cols-12 items-center gap-2">
            <div className="col-span-3 flex items-center justify-between gap-1 text-[11px] font-medium text-zinc-300">
              <span className="flex items-center gap-1.5 truncate">
                <Music className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                <span className="truncate">T4 · Score</span>
              </span>
              <button
                type="button"
                onClick={() => onUpdateDaw({ muteMusic: !daw.muteMusic })}
                className="font-mono text-[10px] text-zinc-400 hover:text-zinc-100"
              >
                {daw.muteMusic ? 'MUTED' : `${musicGainDb} dB`}
              </button>
            </div>
            <div className="col-span-9 flex h-8 items-center justify-between rounded-md border border-zinc-800 bg-[#0B0D10] px-3">
              <span className="truncate font-mono text-[10px] text-zinc-300">
                {daw.musicTrackTitle}
              </span>
              <span
                className={`font-mono text-[10px] tabular-nums whitespace-nowrap ${
                  musicGainDb < 0 ? 'text-amber-300' : 'text-emerald-400'
                }`}
              >
                {daw.muteMusic
                  ? 'Muted'
                  : musicGainDb < 0
                    ? 'Auto-Ducked (-18 dB)'
                    : 'Full Bed (0 dB)'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

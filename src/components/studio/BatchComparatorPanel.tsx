import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { getModelById } from '../../config/models.registry.ts';
import type { GenerationJobDTO } from '../../lib/studioTypes.ts';
import { useSuperStudioStore } from '../../stores/useSuperStudioStore.ts';
import { SafeMedia } from '../shared/SafeMedia.tsx';

function isVideoUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /\.(mp4|webm|mov)(\?|$)/i.test(url);
}

const CLIP_DURATION_SEC = 6;

export function BatchComparatorPanel() {
  const open = useSuperStudioStore((s) => s.comparatorOpen);
  const setOpen = useSuperStudioStore((s) => s.setComparatorOpen);
  const jobs = useSuperStudioStore((s) => s.jobs);
  const compareJobIds = useSuperStudioStore((s) => s.compareJobIds);
  const toggleCompareJob = useSuperStudioStore((s) => s.toggleCompareJob);
  const clearCompare = useSuperStudioStore((s) => s.setCompareJobs);
  const activeJobId = useSuperStudioStore((s) => s.activeJobId);
  const setActiveJob = useSuperStudioStore((s) => s.setActiveJob);
  const deleteJobWithUndo = useSuperStudioStore((s) => s.deleteJobWithUndo);

  const [isPlaying, setIsPlaying] = useState(true);
  const [loop, setLoop] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [progressSec, setProgressSec] = useState(0);

  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  const selectedJobs: GenerationJobDTO[] = compareJobIds
    .map((id) => jobs.find((j) => j.id === id))
    .filter((j): j is GenerationJobDTO => Boolean(j));

  // Master synchronized playback timer (drives image Ken Burns motion + sync clock)
  useEffect(() => {
    if (!open || !isPlaying || selectedJobs.length === 0) return;
    let last = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = ((now - last) / 1000) * speed;
      last = now;
      setProgressSec((prev) => {
        const next = prev + dt;
        if (next >= CLIP_DURATION_SEC) {
          if (loop) return next % CLIP_DURATION_SEC;
          setIsPlaying(false);
          return CLIP_DURATION_SEC;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, loop, open, selectedJobs.length, speed]);

  // Synchronize any real <video> elements with master playback state
  useEffect(() => {
    if (!open) return;
    for (const job of selectedJobs) {
      const el = videoRefs.current[job.id];
      if (!el) continue;
      el.playbackRate = speed;
      el.loop = loop;
      if (Math.abs(el.currentTime - progressSec) > 0.25) {
        try {
          el.currentTime = Math.min(progressSec, el.duration || progressSec);
        } catch {
          // Ignore seek errors before metadata loads
        }
      }
      if (isPlaying) {
        void el.play().catch(() => undefined);
      } else {
        el.pause();
      }
    }
  }, [isPlaying, loop, open, progressSec, selectedJobs, speed]);

  if (!open || selectedJobs.length === 0) return null;

  const pct = (progressSec / CLIP_DURATION_SEC) * 100;
  // Subtle synchronized zoom/pan curve for simulated frame previews
  const previewScale = 1 + (pct / 100) * 0.08;
  const previewShiftX = ((pct / 100) - 0.5) * 4;

  const handleReset = () => {
    setProgressSec(0);
    for (const el of Object.values(videoRefs.current)) {
      if (el) el.currentTime = 0;
    }
  };

  const handleScrub = (value: number) => {
    const nextSec = (value / 100) * CLIP_DURATION_SEC;
    setProgressSec(nextSec);
    for (const el of Object.values(videoRefs.current)) {
      if (el) {
        try {
          el.currentTime = Math.min(nextSec, el.duration || nextSec);
        } catch {
          // Ignorovat
        }
      }
    }
  };

  return (
    <aside
      aria-label="Boční porovnávač variant"
      className="flex h-full w-full flex-col border-l border-zinc-800 bg-[#0F1217] lg:w-[420px] xl:w-[480px] shrink-0"
    >
      <div className="flex items-center justify-between gap-2 border-b border-zinc-800 px-4 py-3">
        <div>
          <h2 className="text-xs font-semibold text-zinc-100">
            Porovnávač variant ({selectedJobs.length}/4)
          </h2>
          <p className="text-[11px] text-zinc-500">
            Synchronizované přehrávání a rychlé mazání
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => clearCompare([])}
            className="rounded px-2 py-1 text-[11px] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          >
            Vyčistit
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Zavřít porovnávač"
            className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Synchronized Transport Controls */}
      <div className="space-y-2 border-b border-zinc-800/80 bg-[#12161E] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
              {isPlaying ? 'Pauza' : 'Přehrát'}
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label="Od začátku"
              className="rounded-md border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-300 hover:border-zinc-500"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLoop((v) => !v)}
              aria-label="Smyčka"
              className={`rounded-md border p-1.5 transition-colors ${
                loop
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-400'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-1 text-[11px]">
            {[0.5, 1, 1.5, 2].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSpeed(r)}
                className={`rounded px-1.5 py-0.5 font-mono tabular-nums ${
                  speed === r
                    ? 'bg-zinc-200 font-semibold text-zinc-950'
                    : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {r}×
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2.5 text-[11px] font-mono tabular-nums text-zinc-400">
          <span>{progressSec.toFixed(1)}s</span>
          <input
            type="range"
            min={0}
            max={100}
            step={0.5}
            value={pct}
            onChange={(e) => handleScrub(Number(e.target.value))}
            aria-label="Synchronizovaná časová osa"
            className="h-1 flex-1 cursor-pointer appearance-none rounded bg-zinc-800 accent-amber-500"
          />
          <span>{CLIP_DURATION_SEC.toFixed(1)}s</span>
        </div>
      </div>

      {/* Synchronized Clips Grid (1–4 side-by-side) */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <div
          className={`grid gap-2.5 ${
            selectedJobs.length >= 2 ? 'grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {selectedJobs.map((job, idx) => {
            const isMain = job.id === activeJobId;
            const variantNo = Number(job.params?.['batchIndex'] ?? idx + 1);
            const model = getModelById(job.modelId);
            const isRealVideo = isVideoUrl(job.outputUrl);
            return (
              <div
                key={job.id}
                className={`flex flex-col overflow-hidden border bg-[#0B0D10] transition-colors ${
                  isMain ? 'border-amber-500' : 'border-zinc-800'
                }`}
              >
                <div className="relative aspect-video overflow-hidden bg-zinc-950">
                  {isRealVideo && job.outputUrl ? (
                    <video
                      ref={(el) => {
                        videoRefs.current[job.id] = el;
                      }}
                      src={job.outputUrl}
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      className="h-full w-full transition-transform duration-100 ease-linear will-change-transform"
                      style={{
                        transform: `scale(${previewScale.toFixed(4)}) translateX(${previewShiftX.toFixed(2)}%)`,
                      }}
                    >
                      <SafeMedia src={job.outputUrl} alt={`Varianta #${variantNo}`} />
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent px-2 py-1.5 font-mono text-[10px] tabular-nums">
                    <span className="font-semibold text-zinc-100">#{variantNo}</span>
                    <span className="text-amber-300">Seed {job.seed}</span>
                  </div>
                  {job.status !== 'completed' && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/65 font-mono text-xs tabular-nums text-amber-300">
                      {job.progress}%
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 p-2 text-[11px]">
                  <div className="flex items-center justify-between gap-1 text-zinc-400">
                    <span className="truncate">{model?.shortName || job.modelId}</span>
                    <span className="font-mono tabular-nums">{job.aspectRatio}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setActiveJob(job.id)}
                      className={`inline-flex flex-1 items-center justify-center gap-1 rounded px-2 py-1 text-[10px] font-medium transition-colors ${
                        isMain
                          ? 'bg-amber-500 text-zinc-950'
                          : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      {isMain && <Check className="h-3 w-3" />}
                      {isMain ? 'Aktivní' : 'Zvolit'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleCompareJob(job.id)}
                      title="Odebrat z porovnání"
                      className="rounded border border-zinc-800 bg-zinc-900 p-1 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                    >
                      <X className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteJobWithUndo(job.id)}
                      title="Smazat nepovedenou variantu (s možností Zpět)"
                      className="rounded border border-zinc-800 bg-zinc-900 p-1 text-zinc-400 hover:border-red-900 hover:text-red-300"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}

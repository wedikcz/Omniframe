import { Loader2 } from 'lucide-react';
import type { GenerationJobDTO } from '../../lib/studioTypes.ts';

interface JobProgressOverlayProps {
  job: GenerationJobDTO | null;
}

export function JobProgressOverlay({ job }: JobProgressOverlayProps) {
  if (!job || (job.status !== 'queued' && job.status !== 'processing')) {
    return null;
  }

  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0B0D10]/80 px-6 backdrop-blur-sm">
      <div className="w-full max-w-sm border border-zinc-800 bg-[#12151B] p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-sm font-medium text-zinc-100">
            <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
            <span className="truncate">{job.activeNode}</span>
          </div>
          <span className="font-mono text-sm tabular-nums text-amber-400">
            {job.progress}%
          </span>
        </div>
        <div className="mt-3 h-1.5 w-full overflow-hidden bg-zinc-800">
          <div
            className="h-full bg-amber-500 transition-[width] duration-300 ease-out"
            style={{ width: `${Math.max(4, job.progress)}%` }}
          />
        </div>
        <p className="mt-3 truncate text-xs text-zinc-400">
          Seed <span className="font-mono tabular-nums text-zinc-300">{job.seed}</span>
          <span className="mx-1.5 text-zinc-600">·</span>
          <span>{job.aspectRatio}</span>
        </p>
      </div>
    </div>
  );
}

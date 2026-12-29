import { useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import { SafeMedia } from './SafeMedia.tsx';

interface CompareSliderProps {
  beforeUrl: string;
  afterUrl: string;
  beforeLabel?: string;
  afterLabel?: string;
}

export function CompareSlider({
  beforeUrl,
  afterUrl,
  beforeLabel = 'Původní',
  afterLabel = 'Vylepšeno',
}: CompareSliderProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [splitPct, setSplitPct] = useState(52);
  const [dragging, setDragging] = useState(false);

  const updateFromClientX = (clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(4, Math.min(96, raw)));
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        setDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!dragging) return;
        updateFromClientX(e.clientX);
      }}
      onPointerUp={() => setDragging(false)}
      className="relative h-full w-full cursor-ew-resize select-none overflow-hidden bg-zinc-950"
      aria-label="A/B comparison viewport"
    >
      <SafeMedia src={afterUrl} alt={afterLabel} className="h-full w-full object-cover" />

      <div
        className="absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
      >
        <SafeMedia
          src={beforeUrl}
          alt={beforeLabel}
          className="h-full w-full object-cover brightness-90 contrast-95 saturate-75"
        />
      </div>

      <div
        className="pointer-events-none absolute inset-y-0 w-px bg-amber-400/90"
        style={{ left: `${splitPct}%` }}
      >
        <div className="flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-950/90 text-amber-400 ring-1 ring-amber-400/70 absolute top-1/2">
          <MoveHorizontal className="h-4 w-4" />
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 bg-black/70 px-2.5 py-1 text-xs font-medium text-zinc-200">
        {beforeLabel}
      </div>
      <div className="pointer-events-none absolute bottom-3 right-3 bg-black/70 px-2.5 py-1 text-xs font-medium text-amber-300">
        {afterLabel}
      </div>
    </div>
  );
}

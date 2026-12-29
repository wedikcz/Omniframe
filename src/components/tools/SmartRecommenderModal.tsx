import { useEffect, useState } from 'react';
import { ArrowRight, Search, Sparkles, X } from 'lucide-react';
import type { StudioMode } from '../../lib/studioTypes.ts';
import { useSuperStudioStore } from '../../stores/useSuperStudioStore.ts';

interface RecItem {
  id: string;
  title: string;
  reason: string;
  targetMode: StudioMode;
  modelId?: string;
  badge: string;
}

interface SmartRecommenderModalProps {
  open: boolean;
  onClose: () => void;
}

export function SmartRecommenderModal({ open, onClose }: SmartRecommenderModalProps) {
  const setMode = useSuperStudioStore((s) => s.setMode);
  const selectModel = useSuperStudioStore((s) => s.selectModel);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<RecItem[]>([]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = window.setTimeout(() => {
      fetch(`/api/tools/recommend?q=${encodeURIComponent(query)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (active && Array.isArray(d?.recommendations)) {
            setResults(d.recommendations);
          }
        })
        .catch(() => {});
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-4 pt-20 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden border border-zinc-700 bg-[#0F1217] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-zinc-800 px-4 py-3">
          <Search className="h-4 w-4 text-amber-400" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Co potřebujete udělat? (např. SSL kontrola, přepis audia, 3D model, střih Reels...)"
            className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Zavřít doporučovač"
            className="text-zinc-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 divide-y divide-zinc-800/80 overflow-y-auto">
          {results.map((rec) => (
            <button
              key={rec.id}
              type="button"
              onClick={() => {
                if (rec.modelId) selectModel(rec.modelId);
                setMode(rec.targetMode);
                onClose();
              }}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-zinc-900"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span className="text-xs font-semibold text-zinc-100">{rec.title}</span>
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                    {rec.badge}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">{rec.reason}</p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-zinc-500" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

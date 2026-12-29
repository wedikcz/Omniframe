import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import {
  MODEL_CATEGORY_LABELS,
  MODELS_REGISTRY,
  type ModelCategory,
} from '../../config/models.registry.ts';
import { useSuperStudioStore } from '../../stores/useSuperStudioStore.ts';

const FILTER_CATEGORIES: Array<ModelCategory | 'all'> = [
  'all',
  't2v',
  'i2v',
  'v2v',
  't2i',
  'inpaint',
  'tts',
  'stt',
  'sfx',
  'lipsync',
  'upscale',
  'bgremove',
  '3d',
  'ocr',
  'embed',
  'llm',
];

export function CatalogDrawer() {
  const open = useSuperStudioStore((s) => s.catalogOpen);
  const setOpen = useSuperStudioStore((s) => s.setCatalogOpen);
  const filter = useSuperStudioStore((s) => s.catalogFilter);
  const setFilter = useSuperStudioStore((s) => s.setCatalogFilter);
  const search = useSuperStudioStore((s) => s.catalogSearch);
  const setSearch = useSuperStudioStore((s) => s.setCatalogSearch);
  const activeModelId = useSuperStudioStore((s) => s.activeModelId);
  const selectModel = useSuperStudioStore((s) => s.selectModel);
  const [originFilter, setOriginFilter] = useState<'all' | 'open_weight' | 'self_hosted' | 'browser'>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MODELS_REGISTRY.filter((m) => {
      if (filter !== 'all' && m.category !== filter) return false;
      if (originFilter === 'open_weight' && m.origin !== 'open_weight') return false;
      if (originFilter === 'browser' && m.provider !== 'browser') return false;
      if (
        originFilter === 'self_hosted' &&
        !['comfyui', 'ollama', 'lmstudio'].includes(m.provider)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.highlights.some((h) => h.toLowerCase().includes(q)) ||
        (m.license || '').toLowerCase().includes(q) ||
        m.vramTier.toLowerCase().includes(q)
      );
    });
  }, [filter, search, originFilter]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-label="Chytrý katalog modelů"
        className="flex h-full w-full max-w-2xl flex-col border-l border-zinc-800 bg-[#101318]"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-zinc-100">
              Chytrý katalog modelů
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              {MODELS_REGISTRY.length} připravených modelů · vše neomezeně zdarma na jednom místě
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Zavřít katalog"
            className="rounded-md p-2 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 border-b border-zinc-800 px-6 py-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Hledat model, funkci nebo úroveň VRAM..."
              className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {([
              { id: 'all' as const, label: 'Všechny zdroje' },
              { id: 'open_weight' as const, label: 'Open-Weight' },
              { id: 'self_hosted' as const, label: 'Vlastní (ComfyUI / Ollama)' },
              { id: 'browser' as const, label: 'Prohlížeč' },
            ]).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setOriginFilter(item.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  originFilter === item.id
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'border border-zinc-800 bg-[#0B0D10] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FILTER_CATEGORIES.map((cat) => {
              const active = filter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilter(cat)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-amber-500 text-zinc-950'
                      : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                  }`}
                >
                  {MODEL_CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 divide-y divide-zinc-800/80 overflow-y-auto px-6">
          {filtered.length === 0 ? (
            <div className="py-16 text-center text-sm text-zinc-500">
              Filtru neodpovídá žádný model.
            </div>
          ) : (
            filtered.map((model) => {
              const selected = model.id === activeModelId;
              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => selectModel(model.id)}
                  className={`flex w-full items-start justify-between gap-4 py-4 text-left transition-colors ${
                    selected ? 'bg-amber-500/5 -mx-6 px-6' : 'hover:bg-zinc-900/60 -mx-6 px-6'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-sm font-semibold text-zinc-100">
                        {model.name}
                      </span>
                      {selected && (
                        <span className="text-xs font-medium text-amber-400">Aktivní</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                      {model.description}
                    </p>
                    <p className="mt-2 text-xs text-zinc-500">
                      <span>{MODEL_CATEGORY_LABELS[model.category]}</span>
                      {model.license && (
                        <>
                          <span className="mx-1.5 text-zinc-700">·</span>
                          <span className="font-mono text-amber-300/90">{model.license}</span>
                        </>
                      )}
                      <span className="mx-1.5 text-zinc-700">·</span>
                      <span>{model.highlights.join(' / ')}</span>
                    </p>
                  </div>
                  <div className="shrink-0 text-right font-mono text-xs tabular-nums">
                    <div className="text-amber-400">Zdarma</div>
                    <div className="mt-1 text-zinc-500">{model.vramTier}</div>
                    <div className="mt-1 text-zinc-500">~{model.estimatedSpeedSec}s</div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

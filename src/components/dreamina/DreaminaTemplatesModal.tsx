import { useState } from 'react';
import { Copy, Sparkles, X } from 'lucide-react';
import { DREAMINA_TEMPLATE_CATEGORIES } from '../../config/dreamina.data.ts';
import type { DreaminaTemplateDTO } from '../../lib/studioTypes.ts';
import { SafeMedia } from '../shared/SafeMedia.tsx';

interface DreaminaTemplatesModalProps {
  open: boolean;
  templates: DreaminaTemplateDTO[];
  onClose: () => void;
  onRemix: (tpl: DreaminaTemplateDTO) => void;
}

export function DreaminaTemplatesModal({
  open,
  templates,
  onClose,
  onRemix,
}: DreaminaTemplatesModalProps) {
  const [category, setCategory] = useState('Vše');

  if (!open) return null;

  const filtered =
    category === 'Vše'
      ? templates
      : templates.filter((t) => t.category === category);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-5xl flex-col overflow-hidden border border-zinc-800 bg-[#0F1217] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Galerie šablon & trendů Dreamina
            </h2>
            <p className="text-xs text-zinc-400">
              Jedním klikem zremixujete kompletní časovou osu včetně přechodů, beat-syncu a titulků zdarma.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zavřít galerii šablon"
            className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-zinc-800/80 bg-[#0B0D10] px-5 py-2.5">
          {DREAMINA_TEMPLATE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-md px-2.5 py-1 text-xs transition-colors ${
                category === cat
                  ? 'bg-amber-500 font-semibold text-zinc-950'
                  : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((tpl) => (
            <div
              key={tpl.id}
              className="group flex flex-col overflow-hidden border border-zinc-800 bg-[#0B0D10] transition-colors hover:border-amber-500/60"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-zinc-950">
                <SafeMedia src={tpl.thumbnailUrl} alt={tpl.title} />
                <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent px-2.5 py-2 text-[10px] font-mono tabular-nums">
                  <span className="rounded bg-black/70 px-1.5 py-0.5 text-amber-300">
                    {tpl.aspectRatio}
                  </span>
                  <span className="rounded bg-black/70 px-1.5 py-0.5 text-zinc-200">
                    {tpl.bpm} BPM · {tpl.durationSec.toFixed(1)}s
                  </span>
                </div>
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 to-transparent px-2.5 py-2 text-[10px] text-zinc-300">
                  <span>{tpl.clips.length} scén · {tpl.captions.length} titulků</span>
                  <span className="inline-flex items-center gap-1 font-mono text-zinc-400">
                    <Copy className="h-3 w-3" />
                    {tpl.remixCount}
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col gap-2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-xs font-semibold text-zinc-100">{tpl.title}</h3>
                  <span className="shrink-0 text-[10px] text-zinc-500">{tpl.category}</span>
                </div>
                <p className="flex-1 text-[11px] leading-relaxed text-zinc-400">
                  {tpl.description}
                </p>
                <button
                  type="button"
                  onClick={() => onRemix(tpl)}
                  className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Remixovat do časové osy
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

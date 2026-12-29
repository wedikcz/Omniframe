import { X } from 'lucide-react';
import { getModelById } from '../../config/models.registry.ts';
import { useSuperStudioStore } from '../../stores/useSuperStudioStore.ts';
import { SafeMedia } from '../shared/SafeMedia.tsx';

export function RemixGalleryDrawer() {
  const open = useSuperStudioStore((s) => s.galleryOpen);
  const setOpen = useSuperStudioStore((s) => s.setGalleryOpen);
  const remixes = useSuperStudioStore((s) => s.remixes);
  const applyRemix = useSuperStudioStore((s) => s.applyRemix);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-label="Komunitní galerie a remix"
        className="flex h-full w-full max-w-4xl flex-col border-l border-zinc-800 bg-[#101318]"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-zinc-100">
              Galerie & Remix
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Kliknutím na Remix načtete přesný model, seed, pohyb kamery i prompt do svého studia
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Zavřít galerii"
            className="rounded-md p-2 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 sm:grid-cols-2">
          {remixes.map((item) => {
            const model = getModelById(item.modelId);
            return (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden border border-zinc-800 bg-[#141820]"
              >
                <div className="aspect-video w-full overflow-hidden bg-zinc-950">
                  <SafeMedia src={item.mediaUrl} alt={item.title} />
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="truncate text-sm font-semibold text-zinc-100">
                      {item.title}
                    </h3>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-500">
                      #{item.seed}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    <span>{item.authorName}</span>
                    <span className="mx-1.5 text-zinc-700">·</span>
                    <span>{model?.shortName || item.modelId}</span>
                    <span className="mx-1.5 text-zinc-700">·</span>
                    <span>{item.aspectRatio}</span>
                    {item.cameraConfig && (
                      <>
                        <span className="mx-1.5 text-zinc-700">·</span>
                        <span>{item.cameraConfig.preset.replace(/_/g, ' ')}</span>
                      </>
                    )}
                  </p>
                  <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                    {item.prompt}
                  </p>
                  <div className="mt-4 flex items-center justify-between border-t border-zinc-800/80 pt-3">
                    <span className="font-mono text-xs tabular-nums text-zinc-500">
                      {item.remixCount} remixů
                    </span>
                    <button
                      type="button"
                      onClick={() => void applyRemix(item)}
                      className="rounded-md bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
                    >
                      Remix
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}

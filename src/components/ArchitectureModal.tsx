import { useEffect } from 'react';
import { Layers, PanelRight, X } from 'lucide-react';
import { useStudioStore } from '../stores/useStudioStore';
import { ArchitectureInspectorPanel } from './ArchitectureInspectorPanel';

export function ArchitectureModal() {
  const {
    architectureModalOpen,
    setArchitectureModalOpen,
    setRoute,
    setWorkspaceTab,
  } = useStudioStore();

  useEffect(() => {
    if (!architectureModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setArchitectureModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [architectureModalOpen, setArchitectureModalOpen]);

  if (!architectureModalOpen) return null;

  function handleOpenTab() {
    setArchitectureModalOpen(false);
    setRoute('studio');
    setWorkspaceTab('architecture');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) setArchitectureModalOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="architecture-modal-title"
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#0B0D10] shadow-2xl"
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-800/90 bg-[#12161B] px-5 py-4">
          <div className="min-w-0 flex items-center gap-2.5">
            <Layers className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="architecture-modal-title"
                className="font-display text-base font-semibold text-zinc-100 truncate"
              >
                PyTorch Multi-Model Architecture Inspector
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                OmniVideoGenModel · OmniExpertRouter · LatentAdapter · TIES-Merging
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenTab}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#0B0D10] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-300 whitespace-nowrap"
            >
              <PanelRight className="h-3.5 w-3.5" aria-hidden="true" />
              Open in Workspace Tab
            </button>
            <button
              type="button"
              aria-label="Close Architecture Modal"
              onClick={() => setArchitectureModalOpen(false)}
              className="rounded-lg border border-zinc-800 bg-[#0B0D10] p-1.5 text-zinc-400 hover:text-zinc-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <ArchitectureInspectorPanel inModal />
        </div>

        <div className="flex shrink-0 items-center justify-end border-t border-zinc-800/90 bg-[#12161B] px-5 py-3">
          <button
            type="button"
            onClick={() => setArchitectureModalOpen(false)}
            className="rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

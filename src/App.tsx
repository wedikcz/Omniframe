import { useEffect, useState } from 'react';
import { Compass, KeyRound, Layers, Sparkles, X } from 'lucide-react';
import { getModelById } from './config/models.registry.ts';
import { StudioHeader } from './components/layout/StudioHeader.tsx';
import { CatalogDrawer } from './components/layout/CatalogDrawer.tsx';
import { RemixGalleryDrawer } from './components/gallery/RemixGalleryDrawer.tsx';
import { KeyApiHubDrawer } from './components/hub/KeyApiHubDrawer.tsx';
import { CinemaVideoStudio } from './components/studio/CinemaVideoStudio.tsx';
import { CreativeCanvasStudio } from './components/canvas/CreativeCanvasStudio.tsx';
import { AudioLipSyncStudio } from './components/audio/AudioLipSyncStudio.tsx';
import { LoraTrainingLab } from './components/lora/LoraTrainingLab.tsx';
import { NodeGraphStudio } from './components/graph/NodeGraphStudio.tsx';
import { ApiAutomationStudio } from './components/api/ApiAutomationStudio.tsx';
import { DreaminaStudio } from './components/dreamina/DreaminaStudio.tsx';
import { AiOsintStudio } from './components/tools/AiOsintStudio.tsx';
import { SmartRecommenderModal } from './components/tools/SmartRecommenderModal.tsx';
import { StudioBeginnerFooter } from './components/layout/StudioBeginnerFooter.tsx';
import { useSuperStudioStore } from './stores/useSuperStudioStore.ts';

export default function App() {
  const mode = useSuperStudioStore((s) => s.mode);
  const activeModelId = useSuperStudioStore((s) => s.activeModelId);
  const setCatalogOpen = useSuperStudioStore((s) => s.setCatalogOpen);
  const setGalleryOpen = useSuperStudioStore((s) => s.setGalleryOpen);
  const setKeyHubOpen = useSuperStudioStore((s) => s.setKeyHubOpen);
  const errorBanner = useSuperStudioStore((s) => s.errorBanner);
  const noticeBanner = useSuperStudioStore((s) => s.noticeBanner);
  const clearBanners = useSuperStudioStore((s) => s.clearBanners);
  const pendingUndoJob = useSuperStudioStore((s) => s.pendingUndoJob);
  const undoDeletedJob = useSuperStudioStore((s) => s.undoDeletedJob);
  const dismissUndoToast = useSuperStudioStore((s) => s.dismissUndoToast);
  const initStudio = useSuperStudioStore((s) => s.initStudio);
  const [recommenderOpen, setRecommenderOpen] = useState(false);

  const model = getModelById(activeModelId);

  useEffect(() => {
    const cleanup = initStudio();
    return cleanup;
  }, [initStudio]);

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#0B0D10] text-zinc-100 lg:h-screen">
      <StudioHeader />

      {/* Akční lišta pracovního prostoru */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 bg-[#0B0D10] px-5 py-2">
        <div className="flex min-w-0 items-center gap-2 text-xs text-zinc-400">
          <span className="truncate font-medium text-zinc-200">{model?.name || activeModelId}</span>
          <span className="text-zinc-700">·</span>
          <span className="font-mono tabular-nums">{model?.vramTier || 'API'}</span>
          <span className="text-zinc-700">·</span>
          <span className="text-amber-400">Zdarma · Bez limitu</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRecommenderOpen(true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:border-emerald-400 hover:text-emerald-200"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Chytrý doporučovač
          </button>
          <button
            type="button"
            onClick={() => setKeyHubOpen(true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 transition-colors hover:border-amber-400 hover:text-amber-200"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Klíč & API Hub
          </button>
          <button
            type="button"
            onClick={() => setCatalogOpen(true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-zinc-800 bg-[#12151B] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white"
          >
            <Layers className="h-3.5 w-3.5 text-zinc-400" />
            Katalog modelů
          </button>
          <button
            type="button"
            onClick={() => setGalleryOpen(true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-zinc-800 bg-[#12151B] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white"
          >
            <Compass className="h-3.5 w-3.5 text-zinc-400" />
            Galerie & Remix
          </button>
        </div>
      </div>

      {(errorBanner || noticeBanner) && (
        <div
          className={`flex shrink-0 items-center justify-between gap-4 border-b px-5 py-2 text-xs ${
            errorBanner
              ? 'border-red-900/60 bg-red-950/40 text-red-200'
              : 'border-zinc-800 bg-[#141820] text-zinc-200'
          }`}
        >
          <span>{errorBanner || noticeBanner}</span>
          <button
            type="button"
            onClick={clearBanners}
            aria-label="Zavřít oznámení"
            className="text-zinc-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <main className="flex min-h-0 flex-1 flex-col lg:overflow-hidden">
        {mode === 'cinema' && <CinemaVideoStudio />}
        {mode === 'dreamina' && <DreaminaStudio />}
        {mode === 'canvas' && <CreativeCanvasStudio />}
        {mode === 'audio' && <AudioLipSyncStudio />}
        {mode === 'lora' && <LoraTrainingLab />}
        {mode === 'graph' && <NodeGraphStudio />}
        {mode === 'tools' && <AiOsintStudio />}
        {mode === 'api' && <ApiAutomationStudio />}
      </main>

      <StudioBeginnerFooter />

      {pendingUndoJob && (
        <div
          role="status"
          className="fixed bottom-12 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-md border border-zinc-700 bg-[#141820] px-4 py-2.5 text-xs text-zinc-100 shadow-2xl"
        >
          <span>
            Varianta (seed <span className="font-mono text-amber-300">{pendingUndoJob.job.seed}</span>) odstraněna.
          </span>
          <button
            type="button"
            onClick={undoDeletedJob}
            className="rounded bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-amber-400"
          >
            Zpět (Undo)
          </button>
          <button
            type="button"
            onClick={dismissUndoToast}
            aria-label="Zavřít oznámení"
            className="text-zinc-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <KeyApiHubDrawer />
      <CatalogDrawer />
      <RemixGalleryDrawer />
      <SmartRecommenderModal open={recommenderOpen} onClose={() => setRecommenderOpen(false)} />
    </div>
  );
}

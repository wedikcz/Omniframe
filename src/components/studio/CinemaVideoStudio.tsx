import { useState } from 'react';
import {
  CheckSquare,
  Columns2,
  Dice5,
  Grid2X2,
  ImagePlus,
  LayoutTemplate,
  Music,
  Play,
  Share2,
  Square,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { getModelById, getModelsByCategories } from '../../config/models.registry.ts';
import { CINEMA_STYLE_PRESETS } from '../../lib/studioTypes.ts';
import { useSuperStudioStore } from '../../stores/useSuperStudioStore.ts';
import { CompareSlider } from '../shared/CompareSlider.tsx';
import { JobProgressOverlay } from '../shared/JobProgressOverlay.tsx';
import { SafeMedia } from '../shared/SafeMedia.tsx';
import { BatchComparatorPanel } from './BatchComparatorPanel.tsx';
import { CameraMotionController } from './CameraMotionController.tsx';

export function CinemaVideoStudio() {
  const activeModelId = useSuperStudioStore((s) => s.activeModelId);
  const selectModel = useSuperStudioStore((s) => s.selectModel);
  const prompt = useSuperStudioStore((s) => s.prompt);
  const setPrompt = useSuperStudioStore((s) => s.setPrompt);
  const negativePrompt = useSuperStudioStore((s) => s.negativePrompt);
  const setNegativePrompt = useSuperStudioStore((s) => s.setNegativePrompt);
  const seed = useSuperStudioStore((s) => s.seed);
  const setSeed = useSuperStudioStore((s) => s.setSeed);
  const aspectRatio = useSuperStudioStore((s) => s.aspectRatio);
  const setAspectRatio = useSuperStudioStore((s) => s.setAspectRatio);
  const cameraConfig = useSuperStudioStore((s) => s.cameraConfig);
  const setCameraConfig = useSuperStudioStore((s) => s.setCameraConfig);
  const selectedStyleId = useSuperStudioStore((s) => s.selectedStyleId);
  const setSelectedStyleId = useSuperStudioStore((s) => s.setSelectedStyleId);
  const modelParams = useSuperStudioStore((s) => s.modelParams);
  const setModelParam = useSuperStudioStore((s) => s.setModelParam);
  const enhancingPrompt = useSuperStudioStore((s) => s.enhancingPrompt);
  const enhancePrompt = useSuperStudioStore((s) => s.enhancePrompt);
  const submitGeneration = useSuperStudioStore((s) => s.submitGeneration);
  const submitBatchGeneration = useSuperStudioStore((s) => s.submitBatchGeneration);
  const batchCount = useSuperStudioStore((s) => s.batchCount);
  const setBatchCount = useSuperStudioStore((s) => s.setBatchCount);
  const batchSeedMode = useSuperStudioStore((s) => s.batchSeedMode);
  const setBatchSeedMode = useSuperStudioStore((s) => s.setBatchSeedMode);
  const batchSeedStep = useSuperStudioStore((s) => s.batchSeedStep);
  const setBatchSeedStep = useSuperStudioStore((s) => s.setBatchSeedStep);
  const compareJobIds = useSuperStudioStore((s) => s.compareJobIds);
  const toggleCompareJob = useSuperStudioStore((s) => s.toggleCompareJob);
  const setCompareJobs = useSuperStudioStore((s) => s.setCompareJobs);
  const comparatorOpen = useSuperStudioStore((s) => s.comparatorOpen);
  const setComparatorOpen = useSuperStudioStore((s) => s.setComparatorOpen);
  const deleteJobWithUndo = useSuperStudioStore((s) => s.deleteJobWithUndo);
  const generating = useSuperStudioStore((s) => s.generating);
  const jobs = useSuperStudioStore((s) => s.jobs);
  const activeJobId = useSuperStudioStore((s) => s.activeJobId);
  const setActiveJob = useSuperStudioStore((s) => s.setActiveJob);
  const activeMediaUrl = useSuperStudioStore((s) => s.activeMediaUrl);
  const activeComparisonUrl = useSuperStudioStore((s) => s.activeComparisonUrl);
  const loras = useSuperStudioStore((s) => s.loras);
  const selectedLoraId = useSuperStudioStore((s) => s.selectedLoraId);
  const loraWeight = useSuperStudioStore((s) => s.loraWeight);
  const setSelectedLora = useSuperStudioStore((s) => s.setSelectedLora);
  const publishCurrentToGallery = useSuperStudioStore((s) => s.publishCurrentToGallery);

  const setMode = useSuperStudioStore((s) => s.setMode);

  const [compareMode, setCompareMode] = useState(false);
  const [gridView, setGridView] = useState(false);
  const [initImageName, setInitImageName] = useState<string | null>(null);
  const [endImageName, setEndImageName] = useState<string | null>(null);
  const [charRefName, setCharRefName] = useState<string | null>(null);
  const [motionRefName, setMotionRefName] = useState<string | null>(null);
  const [audioRefName, setAudioRefName] = useState<string | null>(null);
  const [showAllParams, setShowAllParams] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishTitle, setPublishTitle] = useState('');

  const videoModels = getModelsByCategories(['t2v', 'i2v', 'v2v']);
  const model = getModelById(activeModelId) ?? videoModels[0];
  const isSeedancePro = model.id === 'own-seedance-2.5-pro';
  const activeJob = jobs.find((j) => j.id === activeJobId) ?? null;
  const activeBatchId =
    typeof activeJob?.params?.['batchId'] === 'string' ? activeJob.params['batchId'] : null;
  const batchJobs = activeBatchId
    ? jobs
        .filter((j) => j.params?.['batchId'] === activeBatchId)
        .sort(
          (a, b) =>
            Number(a.params?.['batchIndex'] ?? 0) - Number(b.params?.['batchIndex'] ?? 0)
        )
    : [];
  const hasBatch = batchJobs.length > 1;
  const activeStyle = CINEMA_STYLE_PRESETS.find((st) => st.id === selectedStyleId);

  const formatVariantLabel = (n: number) => {
    if (n === 1) return 'Generovat';
    if (n >= 2 && n <= 4) return `Generovat ${n} varianty`;
    return `Generovat ${n} variant`;
  };

  const seedPreviewList =
    batchSeedMode === 'incremental'
      ? Array.from({ length: batchCount }, (_, i) => seed + i * batchSeedStep)
      : [];

  const handleGenerate = () => {
    if (batchCount > 1) {
      setCompareMode(false);
      setGridView(true);
      void submitBatchGeneration({ count: batchCount, mode: 'cinema' });
    } else {
      setGridView(false);
      void submitGeneration({ mode: 'cinema' });
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row lg:overflow-hidden">
      <aside className="flex flex-col gap-5 overflow-y-auto border-b border-zinc-800/80 bg-[#0F1217] p-5 lg:w-[300px] lg:shrink-0 lg:border-b-0 lg:border-r xl:w-[320px]">
        <div className="space-y-2">
          <label className="text-xs font-semibold text-zinc-200">Video pipeline</label>
          <select
            value={model.id}
            onChange={(e) => selectModel(e.target.value)}
            className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
          >
            {videoModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} (Zdarma · {m.vramTier})
              </option>
            ))}
          </select>
          <p className="text-xs text-zinc-500">
            <span>{model.highlights.join(' / ')}</span>
            <span className="mx-1.5 text-zinc-700">·</span>
            <span className="font-mono tabular-nums">~{model.estimatedSpeedSec}s</span>
          </p>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-semibold text-zinc-200">Poměr stran</span>
          <div className="flex flex-wrap gap-1.5">
            {model.supportedAspectRatios.map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => setAspectRatio(ratio)}
                className={`rounded-md px-2.5 py-1.5 font-mono text-xs tabular-nums transition-colors ${
                  aspectRatio === ratio
                    ? 'bg-amber-500 text-zinc-950 font-semibold'
                    : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                }`}
              >
                {ratio}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-semibold text-zinc-200">Filmový styl</span>
          <div className="flex flex-wrap gap-1.5">
            {CINEMA_STYLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setSelectedStyleId(preset.id);
                  if (model.supportedAspectRatios.includes(preset.aspectRatio)) {
                    setAspectRatio(preset.aspectRatio);
                  }
                }}
                className={`rounded-md px-2.5 py-1 text-xs transition-colors ${
                  selectedStyleId === preset.id
                    ? 'bg-zinc-200 text-zinc-950 font-medium'
                    : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 border-y border-zinc-800/80 py-4">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-zinc-200">
              {isSeedancePro ? 'Vstupy OWN-Seedance 2.5 PRO' : 'Vstupní média'}
            </span>
            {isSeedancePro && (
              <span className="font-mono text-[10px] text-amber-400">Start/End + Ref</span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-zinc-700 bg-zinc-900/50 px-2 py-2.5 text-center transition-colors hover:border-amber-500/60">
              <ImagePlus className="h-3.5 w-3.5 text-amber-400" />
              <span className="mt-1 w-full truncate text-[11px] text-zinc-300">
                {initImageName || 'Start snímek'}
              </span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => setInitImageName(e.target.files?.[0]?.name || null)}
              />
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-zinc-700 bg-zinc-900/50 px-2 py-2.5 text-center transition-colors hover:border-amber-500/60">
              <ImagePlus className="h-3.5 w-3.5 text-sky-400" />
              <span className="mt-1 w-full truncate text-[11px] text-zinc-300">
                {endImageName || 'End snímek'}
              </span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => setEndImageName(e.target.files?.[0]?.name || null)}
              />
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-zinc-700 bg-zinc-900/50 px-2 py-2.5 text-center transition-colors hover:border-amber-500/60">
              <Upload className="h-3.5 w-3.5 text-zinc-400" />
              <span className="mt-1 w-full truncate text-[11px] text-zinc-300">
                {charRefName || 'Reference postavy'}
              </span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => setCharRefName(e.target.files?.[0]?.name || null)}
              />
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-zinc-700 bg-zinc-900/50 px-2 py-2.5 text-center transition-colors hover:border-amber-500/60">
              <Music className="h-3.5 w-3.5 text-emerald-400" />
              <span className="mt-1 w-full truncate text-[11px] text-zinc-300">
                {audioRefName || motionRefName || 'Audio / Pohyb'}
              </span>
              <input
                type="file"
                accept="audio/*,video/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (file.type.startsWith('audio/')) setAudioRefName(file.name);
                  else setMotionRefName(file.name);
                }}
              />
            </label>
          </div>
        </div>

        {model.supportsCameraControl && (
          <CameraMotionController config={cameraConfig} onChange={setCameraConfig} />
        )}

        {model.supportsLoRA && (
          <div className="space-y-2 border-t border-zinc-800/80 pt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-200">Vlastní LoRA</span>
              <span className="font-mono tabular-nums text-zinc-400">
                {loraWeight.toFixed(2)}
              </span>
            </div>
            <select
              value={selectedLoraId || ''}
              onChange={(e) => setSelectedLora(e.target.value || null)}
              className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="">Žádná</option>
              {loras.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.triggerWord})
                </option>
              ))}
            </select>
            {selectedLoraId && (
              <input
                type="range"
                min={0.1}
                max={1.5}
                step={0.05}
                value={loraWeight}
                onChange={(e) => setSelectedLora(selectedLoraId, Number(e.target.value))}
                className="h-1 w-full cursor-pointer appearance-none rounded bg-zinc-800 accent-amber-500"
              />
            )}
          </div>
        )}

        <div className="space-y-3 border-t border-zinc-800/80 pt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-zinc-200">Parametry modelu</span>
            {model.paramSchema.length > 4 && (
              <button
                type="button"
                onClick={() => setShowAllParams((v) => !v)}
                className="text-[11px] font-medium text-amber-400 hover:text-amber-300"
              >
                {showAllParams
                  ? 'Skrýt pokročilé'
                  : `Zobrazit vše (${model.paramSchema.length})`}
              </button>
            )}
          </div>
          {(showAllParams || isSeedancePro ? model.paramSchema : model.paramSchema.slice(0, 4)).map((p) => (
            <label key={p.key} className="block space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">{p.label}</span>
                <span className="font-mono tabular-nums text-zinc-200">
                  {typeof (modelParams[p.key] ?? p.defaultValue) === 'boolean'
                    ? (modelParams[p.key] ?? p.defaultValue)
                      ? 'Zapnuto'
                      : 'Vypnuto'
                    : String(modelParams[p.key] ?? p.defaultValue)}
                </span>
              </div>
              {p.type === 'number' && (
                <input
                  type="range"
                  min={p.min}
                  max={p.max}
                  step={p.step}
                  value={Number(modelParams[p.key] ?? p.defaultValue)}
                  onChange={(e) => setModelParam(p.key, Number(e.target.value))}
                  className="h-1 w-full cursor-pointer appearance-none rounded bg-zinc-800 accent-amber-500"
                />
              )}
              {p.type === 'select' && (
                <select
                  value={String(modelParams[p.key] ?? p.defaultValue)}
                  onChange={(e) => setModelParam(p.key, e.target.value)}
                  className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-2.5 py-1.5 text-xs text-zinc-200"
                >
                  {p.options?.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              )}
              {p.type === 'boolean' && (
                <input
                  type="checkbox"
                  checked={Boolean(modelParams[p.key] ?? p.defaultValue)}
                  onChange={(e) => setModelParam(p.key, e.target.checked)}
                  className="h-4 w-4 accent-amber-500"
                />
              )}
            </label>
          ))}
        </div>
        {/* Pokročilý panel dávkového generování (1–8 variant) */}
        <div className="space-y-3 border-t border-zinc-800/80 pt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-zinc-200">Dávkové generování</span>
            <span className="font-mono tabular-nums text-amber-400">
              {batchCount} {batchCount === 1 ? 'varianta' : batchCount <= 4 ? 'varianty' : 'variant'}
            </span>
          </div>

          <input
            type="range"
            min={1}
            max={8}
            step={1}
            value={batchCount}
            onChange={(e) => setBatchCount(Number(e.target.value))}
            aria-label="Počet variant v dávce (1 až 8)"
            className="h-1 w-full cursor-pointer appearance-none rounded bg-zinc-800 accent-amber-500"
          />

          <div className="grid grid-cols-4 gap-1">
            {[1, 2, 4, 8].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setBatchCount(n)}
                className={`rounded py-1 font-mono text-[11px] tabular-nums transition-colors ${
                  batchCount === n
                    ? 'bg-amber-500 font-semibold text-zinc-950'
                    : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                }`}
              >
                {n}×
              </button>
            ))}
          </div>

          {batchCount > 1 && (
            <div className="space-y-2.5 border border-zinc-800/80 bg-[#0B0D10] p-2.5">
              <div className="grid grid-cols-2 gap-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setBatchSeedMode('random')}
                  className={`rounded py-1 font-medium transition-colors ${
                    batchSeedMode === 'random'
                      ? 'bg-zinc-200 text-zinc-950'
                      : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Náhodné seedy
                </button>
                <button
                  type="button"
                  onClick={() => setBatchSeedMode('incremental')}
                  className={`rounded py-1 font-medium transition-colors ${
                    batchSeedMode === 'incremental'
                      ? 'bg-zinc-200 text-zinc-950'
                      : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Offset (+krok)
                </button>
              </div>

              {batchSeedMode === 'incremental' && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    {[1, 10, 100].map((step) => (
                      <button
                        key={step}
                        type="button"
                        onClick={() => setBatchSeedStep(step)}
                        className={`flex-1 rounded py-1 font-mono text-[10px] tabular-nums transition-colors ${
                          batchSeedStep === step
                            ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                            : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        +{step}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      value={batchSeedStep}
                      onChange={(e) => setBatchSeedStep(Number(e.target.value))}
                      aria-label="Vlastní krok seedu"
                      className="w-16 rounded border border-zinc-800 bg-[#12151B] px-1.5 py-1 font-mono text-[10px] tabular-nums text-zinc-200 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                  <p className="font-mono text-[10px] leading-relaxed text-zinc-500 tabular-nums">
                    Seedy: {seedPreviewList.slice(0, 4).join(', ')}
                    {seedPreviewList.length > 4 ? ` … +${seedPreviewList.length - 4}` : ''}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col bg-[#0B0D10]">
        <div className="relative flex flex-1 flex-col items-center justify-center p-5 lg:min-h-0">
          <div className="relative aspect-video w-full max-w-4xl overflow-hidden border border-zinc-800 bg-zinc-950">
            {gridView && hasBatch ? (
              <div
                className={`grid h-full w-full gap-1 bg-zinc-900 p-1 ${
                  batchJobs.length <= 2
                    ? 'grid-cols-2'
                    : batchJobs.length <= 4
                    ? 'grid-cols-2 grid-rows-2'
                    : 'grid-cols-2 grid-rows-4 sm:grid-cols-4 sm:grid-rows-2'
                }`}
              >
                {batchJobs.map((bJob, idx) => {
                  const selected = bJob.id === activeJobId;
                  const pinned = compareJobIds.includes(bJob.id);
                  const variantNo = Number(bJob.params?.['batchIndex'] ?? idx + 1);
                  return (
                    <div
                      key={bJob.id}
                      onClick={() => {
                        setActiveJob(bJob.id);
                        if (bJob.status === 'completed' && selected) {
                          setGridView(false);
                        }
                      }}
                      className={`group relative h-full w-full cursor-pointer overflow-hidden border text-left transition-colors ${
                        selected
                          ? 'border-amber-500 ring-1 ring-amber-500/60'
                          : 'border-zinc-800 hover:border-zinc-600'
                      }`}
                    >
                      <SafeMedia src={bJob.outputUrl} alt={`${bJob.prompt} #${variantNo}`} />
                      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent px-2 py-1.5 text-[10px] font-mono tabular-nums">
                        <span className="font-semibold text-zinc-100">#{variantNo}</span>
                        <span className="text-amber-300">Seed {bJob.seed}</span>
                      </div>
                      {bJob.status !== 'completed' && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/65 px-2 text-center">
                          <span className="font-mono text-xs font-semibold tabular-nums text-amber-300">
                            {bJob.progress}%
                          </span>
                          <span className="mt-0.5 truncate text-[10px] text-zinc-300">
                            {bJob.activeNode}
                          </span>
                        </div>
                      )}
                      <div
                        className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/85 to-transparent px-1.5 py-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => toggleCompareJob(bJob.id)}
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                            pinned
                              ? 'bg-amber-500 text-zinc-950'
                              : 'bg-zinc-950/80 text-zinc-200 hover:bg-zinc-800'
                          }`}
                        >
                          {pinned ? <CheckSquare className="h-3 w-3" /> : <Square className="h-3 w-3" />}
                          Porovnat
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteJobWithUndo(bJob.id)}
                          title="Smazat variantu (s možností Zpět)"
                          className="rounded bg-zinc-950/80 p-1 text-zinc-300 hover:bg-red-950 hover:text-red-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : compareMode && activeComparisonUrl ? (
              <CompareSlider
                beforeUrl={activeComparisonUrl}
                afterUrl={activeMediaUrl}
                beforeLabel="Referenční záběr"
                afterLabel={model.shortName}
              />
            ) : (
              <>
                <SafeMedia src={activeMediaUrl} alt={prompt.slice(0, 80)} />
                <JobProgressOverlay job={activeJob} />
              </>
            )}
          </div>

          <div className="mt-3 flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
            <div className="flex flex-wrap items-center gap-2">
              <span>{model.name}</span>
              <span className="text-zinc-700">·</span>
              <span className="font-mono tabular-nums">{aspectRatio}</span>
              <span className="text-zinc-700">·</span>
              <span className="font-mono tabular-nums">Seed {activeJob?.seed ?? seed}</span>
              {hasBatch && (
                <>
                  <span className="text-zinc-700">·</span>
                  <span className="font-mono tabular-nums text-amber-300">
                    Dávka {batchJobs.filter((j) => j.status === 'completed').length}/{batchJobs.length}
                  </span>
                </>
              )}
              {model.supportsCameraControl && (
                <>
                  <span className="text-zinc-700">·</span>
                  <span>{cameraConfig.preset.replace(/_/g, ' ')}</span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {hasBatch && (
                <button
                  type="button"
                  onClick={() => {
                    setCompareMode(false);
                    setGridView((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 transition-colors ${
                    gridView
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                  }`}
                >
                  <Grid2X2 className="h-3.5 w-3.5" />
                  Mřížka ({batchJobs.length})
                </button>
              )}
              {(hasBatch || compareJobIds.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    if (compareJobIds.length === 0 && hasBatch) {
                      setCompareJobs(batchJobs.slice(0, 4).map((j) => j.id));
                    } else {
                      setComparatorOpen(!comparatorOpen);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 transition-colors ${
                    comparatorOpen
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  Porovnávač ({compareJobIds.length || Math.min(4, batchJobs.length)})
                </button>
              )}
              {activeComparisonUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setGridView(false);
                    setCompareMode((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 transition-colors ${
                    compareMode && !gridView
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  A/B
                </button>
              )}
              <button
                type="button"
                onClick={() => setMode('dreamina')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-amber-300 transition-colors hover:bg-amber-500/20"
              >
                <LayoutTemplate className="h-3.5 w-3.5" />
                Stříhat v Dreamina
              </button>
              <button
                type="button"
                onClick={() => setPublishOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-zinc-400 transition-colors hover:bg-zinc-900 hover:text-zinc-200"
              >
                <Share2 className="h-3.5 w-3.5" />
                Sdílet do galerie
              </button>
            </div>
          </div>

          {publishOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void publishCurrentToGallery(publishTitle);
                setPublishTitle('');
                setPublishOpen(false);
              }}
              className="mt-3 flex w-full max-w-4xl items-center gap-2 border border-zinc-800 bg-[#12151B] p-2.5"
            >
              <input
                type="text"
                value={publishTitle}
                onChange={(e) => setPublishTitle(e.target.value)}
                placeholder="Pojmenujte svůj záběr pro galerii..."
                className="flex-1 bg-transparent px-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
              />
              <button
                type="submit"
                className="whitespace-nowrap rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
              >
                Publikovat
              </button>
            </form>
          )}
        </div>

        <div className="border-t border-zinc-800/80 bg-[#0F1217] p-4">
          <div className="mx-auto max-w-4xl space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row">
              <textarea
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Popište scénu, pohyb kamery, světlo a atmosféru..."
                className="min-w-0 flex-1 resize-none rounded-md border border-zinc-800 bg-[#0B0D10] px-3.5 py-2.5 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
              />
              <div className="flex shrink-0 flex-row gap-2 sm:flex-col">
                <button
                  type="button"
                  disabled={generating}
                  onClick={handleGenerate}
                  className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{generating ? 'Generuji...' : formatVariantLabel(batchCount)}</span>
                </button>
                <button
                  type="button"
                  disabled={enhancingPrompt}
                  onClick={() => void enhancePrompt(activeStyle?.label)}
                  className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white disabled:opacity-50"
                >
                  <Wand2 className="h-3.5 w-3.5 text-amber-400" />
                  {enhancingPrompt ? 'Vylepšuji...' : 'Chytrý prompt'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <input
                type="text"
                value={negativePrompt}
                onChange={(e) => setNegativePrompt(e.target.value)}
                placeholder="Negativní prompt..."
                className="min-w-[180px] flex-1 rounded-md border border-zinc-800/80 bg-[#0B0D10] px-2.5 py-1.5 text-xs text-zinc-300 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
                <span className="text-zinc-500">
                  {batchCount > 1 && batchSeedMode === 'random'
                    ? 'Seed (náhodný)'
                    : 'Výchozí seed'}
                </span>
                <input
                  type="number"
                  value={seed}
                  disabled={batchCount > 1 && batchSeedMode === 'random'}
                  onChange={(e) => setSeed(Math.max(0, Number(e.target.value) || 0))}
                  className="w-24 rounded-md border border-zinc-800/80 bg-[#0B0D10] px-2 py-1.5 font-mono text-xs tabular-nums text-zinc-200 focus:border-zinc-600 focus:outline-none disabled:opacity-45"
                />
                <button
                  type="button"
                  aria-label="Náhodný seed"
                  disabled={batchCount > 1 && batchSeedMode === 'random'}
                  onClick={() => setSeed(Math.floor(Math.random() * 999_999) + 1)}
                  className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-40"
                >
                  <Dice5 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {jobs.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pt-1">
                {jobs.slice(0, 16).map((job) => {
                  const selected = job.id === activeJobId;
                  const pinned = compareJobIds.includes(job.id);
                  const bIdx = job.params?.['batchIndex'];
                  return (
                    <div
                      key={job.id}
                      onClick={() => {
                        setActiveJob(job.id);
                        if (typeof job.params?.['batchId'] !== 'string') {
                          setGridView(false);
                        }
                      }}
                      title={`Seed ${job.seed}`}
                      className={`group relative h-12 w-20 shrink-0 cursor-pointer overflow-hidden border transition-colors ${
                        selected
                          ? 'border-amber-500'
                          : pinned
                          ? 'border-amber-500/50'
                          : 'border-zinc-800 hover:border-zinc-600'
                      }`}
                    >
                      <SafeMedia src={job.outputUrl} alt={job.prompt} />
                      {typeof bIdx === 'number' && job.status === 'completed' && (
                        <span className="absolute left-1 top-1 bg-black/75 px-1 font-mono text-[9px] tabular-nums text-amber-300">
                          #{bIdx}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteJobWithUndo(job.id);
                        }}
                        aria-label="Smazat variantu"
                        className="absolute right-0.5 top-0.5 hidden rounded bg-black/80 p-0.5 text-zinc-300 hover:text-red-300 group-hover:block"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                      {job.status !== 'completed' && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/65 font-mono text-[10px] tabular-nums text-amber-300">
                          {job.progress}%
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      <BatchComparatorPanel />
    </div>
  );
}

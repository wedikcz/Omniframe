import {
  AlertCircle,
  CheckCircle2,
  Link2,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  VIDEO_MODELS,
  calculateMasteringSurcharge,
  calculateTotalCredits,
} from '../lib/studioLogic';
import { useStudioStore, type WorkspaceTab } from '../stores/useStudioStore';
import { ArchitectureInspectorPanel } from './ArchitectureInspectorPanel';
import { BrandKitPanel } from './BrandKitPanel';
import { ProductionBiblePanel } from './ProductionBiblePanel';
import { RouterLiveWidget } from './RouterLiveWidget';
import { SceneCard } from './SceneCard';
import { TimelinePlayer } from './TimelinePlayer';

export function ExecutionWorkspace() {
  const {
    projectTitle,
    directorSummary,
    aspectRatio,
    targetFps,
    projectStatus,
    scenes,
    wallet,
    brandKit,
    productionAssets,
    daw,
    masteringTier,
    qualityGuardEnabled,
    simulateCriticDefectOnScene1,
    simulateFailureOnScene2,
    workspaceTab,
    activeRouterTelemetry,
    isExecutingPipeline,
    pipelineError,
    setWorkspaceTab,
    setMasteringTier,
    setQualityGuardEnabled,
    setSimulateCriticDefectOnScene1,
    setSimulateFailureOnScene2,
    updateDaw,
    updateScene,
    addBlankScene,
    removeScene,
    approveAndExecute,
    setRoute,
  } = useStudioStore();

  const masteringSurcharge = calculateMasteringSurcharge(scenes, masteringTier);
  const totalCredits = calculateTotalCredits(scenes, masteringTier);
  const totalDuration = scenes.reduce((sum, s) => sum + Number(s.durationSec), 0);
  const canEdit = !isExecutingPipeline;

  const tabs: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'storyboard', label: 'Storyboard' },
    { id: 'assets', label: `Cast & Assets (${productionAssets.length})` },
    { id: 'brandkit', label: 'Brand Kit' },
    { id: 'architecture', label: 'Architecture' },
    { id: 'pipeline', label: 'Pipeline' },
    { id: 'timeline', label: 'Timeline' },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#0B0D10]">
      {/* Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 px-4 sm:px-6 py-3.5 shrink-0">
        <div className="min-w-0">
          <h1 className="truncate font-display text-base font-semibold text-zinc-100">
            {projectTitle}
          </h1>
          <p className="font-mono text-xs text-zinc-400 tabular-nums">
            {scenes.length} scenes · {totalDuration}s · Est. {totalCredits} cr
            {masteringSurcharge > 0 ? ` (incl. +${masteringSurcharge} cr 4K/60fps)` : ''} ·{' '}
            <span
              className={
                projectStatus === 'completed'
                  ? 'text-emerald-400'
                  : projectStatus === 'failed'
                    ? 'text-red-400'
                    : 'text-zinc-300'
              }
            >
              {projectStatus.replace(/_/g, ' ')}
            </span>
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Execution workspace views"
          className="flex max-w-full overflow-x-auto items-center gap-1 rounded-lg border border-zinc-800 bg-[#12161B] p-1"
        >
          {tabs.map((tab) => {
            const active = workspaceTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setWorkspaceTab(tab.id)}
                className={`rounded-md px-2.5 sm:px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {pipelineError && (
        <div
          role="alert"
          className="mx-4 sm:mx-6 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-900/80 bg-red-950/40 px-4 py-2.5 text-xs text-red-200 shrink-0"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0" aria-hidden="true" />
            <span>{pipelineError}</span>
          </div>
          {pipelineError.toLowerCase().includes('insufficient') && (
            <button
              type="button"
              onClick={() => setRoute('ledger')}
              className="rounded bg-red-500/20 px-2.5 py-1 font-medium text-red-100 hover:bg-red-500/30 whitespace-nowrap"
            >
              Open Credit Ledger
            </button>
          )}
        </div>
      )}

      {/* Workspace Body */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        {workspaceTab === 'storyboard' && (
          <div className="space-y-3">
            <div className="rounded-xl border border-zinc-800/80 bg-[#12161B] p-4">
              <div className="mb-1 text-xs font-medium text-zinc-400">
                Director Treatment &amp; OmniEngine Routing Plan
              </div>
              <p className="text-sm leading-relaxed text-zinc-200">
                {directorSummary}
              </p>
            </div>

            {scenes.map((scene, index) => (
              <div key={scene.id} className="space-y-2">
                <SceneCard
                  scene={scene}
                  canEdit={canEdit}
                  canDelete={scenes.length > 1}
                  aspectRatio={aspectRatio}
                  targetFps={targetFps}
                  productionAssets={productionAssets}
                  daw={daw}
                  masteringTier={masteringTier}
                  qualityGuard={qualityGuardEnabled}
                  onUpdate={(patch) => updateScene(scene.id, patch)}
                  onDelete={() => removeScene(scene.id)}
                />

                {/* Seamless Continuity Connector between Scene N and Scene N+1 */}
                {index < scenes.length - 1 && (
                  <div className="flex items-center justify-center py-0.5">
                    <button
                      type="button"
                      disabled={!canEdit}
                      aria-pressed={scene.chainToNext}
                      onClick={() =>
                        updateScene(scene.id, { chainToNext: !scene.chainToNext })
                      }
                      className={`inline-flex items-center gap-2 rounded-md border px-3 py-1 text-xs font-medium transition-colors ${
                        scene.chainToNext
                          ? 'border-sky-500/50 bg-sky-500/10 text-sky-300'
                          : 'border-zinc-800 bg-[#12161B] text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {scene.chainToNext
                          ? `Chain Continuity Active (Scene 0${index + 1} last frame -> Scene 0${index + 2} init_image)`
                          : `Chain Continuity Off (Independent generation)`}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            ))}

            {canEdit && scenes.length < 10 && (
              <button
                type="button"
                onClick={addBlankScene}
                className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-zinc-700 px-4 py-2.5 text-xs font-medium text-zinc-300 hover:border-zinc-500 hover:text-zinc-100"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Scene
              </button>
            )}
          </div>
        )}

        {workspaceTab === 'assets' && <ProductionBiblePanel />}

        {workspaceTab === 'brandkit' && <BrandKitPanel />}

        {workspaceTab === 'architecture' && <ArchitectureInspectorPanel />}

        {workspaceTab === 'pipeline' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-zinc-800 bg-[#12161B] p-4">
                <div className="text-xs text-zinc-400">Available Credits</div>
                <div className="mt-1 font-mono text-xl font-semibold text-zinc-100 tabular-nums">
                  {wallet.creditBalance}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-[#12161B] p-4">
                <div className="text-xs text-zinc-400">Atomic Hold</div>
                <div className="mt-1 font-mono text-xl font-semibold text-amber-400 tabular-nums">
                  {wallet.heldCredits}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-[#12161B] p-4">
                <div className="text-xs text-zinc-400">Committed Spend</div>
                <div className="mt-1 font-mono text-xl font-semibold text-emerald-400 tabular-nums">
                  {wallet.committedCredits}
                </div>
              </div>
            </div>

            <RouterLiveWidget
              activeRouterTelemetry={activeRouterTelemetry}
              scenes={scenes}
              isExecutingPipeline={isExecutingPipeline}
            />

            <div className="space-y-3">
              {scenes.map((scene) => {
                const spec = VIDEO_MODELS[scene.modelId];
                return (
                  <div
                    key={scene.id}
                    className="rounded-xl border border-zinc-800 bg-[#12161B] p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-zinc-400 tabular-nums">
                          0{scene.sceneIndex + 1}
                        </span>
                        <span className="font-semibold text-zinc-100">
                          {scene.title}
                        </span>
                        <span className="text-zinc-500">·</span>
                        <span className="font-mono text-zinc-300">{spec.name}</span>
                      </div>

                      <div className="flex items-center gap-3 font-mono tabular-nums">
                        <span
                          className={
                            scene.creditState === 'committed'
                              ? 'text-emerald-400'
                              : scene.creditState === 'released'
                                ? 'text-amber-300'
                                : 'text-zinc-400'
                          }
                        >
                          {scene.creditCost} cr ({scene.creditState})
                        </span>
                        <span className="text-zinc-200">{scene.progress}%</span>
                      </div>
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className={`h-full transition-all duration-300 ${
                          scene.status === 'failed'
                            ? 'bg-red-500'
                            : scene.status === 'completed'
                              ? 'bg-emerald-500'
                              : scene.status === 'retrying' || scene.status === 'critic_review'
                                ? 'bg-amber-400'
                                : 'bg-sky-400'
                        }`}
                        style={{ width: `${scene.progress}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                      <span>
                        {scene.status === 'completed'
                          ? scene.criticNote || 'Clip uploaded to R2 and credits committed'
                          : scene.status === 'failed'
                            ? scene.errorMessage
                            : scene.status === 'critic_review'
                              ? 'AI Vision Critic inspecting frames against prompt...'
                              : scene.status === 'retrying'
                                ? scene.criticNote || 'Self-healing retry with refined prompt...'
                                : scene.status === 'running'
                                  ? `Rendering on OmniEngine Diffusers (${scene.cameraMovement})${
                                      scene.initImageDataUrl ? ' · init_image linked' : ''
                                    }...`
                                  : scene.status === 'queued'
                                    ? 'Queued in OmniEngine worker pool'
                                    : 'Awaiting human approval'}
                      </span>
                      <div className="flex items-center gap-2">
                        {scene.criticRetryCount > 0 && (
                          <span className="font-mono text-[11px] text-amber-300">
                            Self-Healed (1 retry)
                          </span>
                        )}
                        {scene.status === 'completed' && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                        )}
                      </div>
                    </div>

                    {scene.initImageDataUrl && (
                      <div className="flex items-center gap-2 pt-1 text-[11px] font-mono text-sky-300">
                        <img
                          src={scene.initImageDataUrl}
                          alt={`Init frame for scene ${scene.sceneIndex + 1}`}
                          className="h-9 w-16 rounded border border-zinc-700 object-cover"
                        />
                        <span>Seamless Continuity init_image applied from previous clip</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {workspaceTab === 'timeline' && (
          <TimelinePlayer
            projectTitle={projectTitle}
            projectStatus={projectStatus}
            aspectRatio={aspectRatio}
            scenes={scenes}
            brandKit={brandKit}
            daw={daw}
            masteringTier={masteringTier}
            onUpdateDaw={updateDaw}
          />
        )}
      </div>

      {/* HITL Approval & Mastering Control Bar */}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-zinc-800/90 bg-[#0E1116] px-4 sm:px-6 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-400">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <label htmlFor="master-tier" className="sr-only">
              Cinema mastering tier
            </label>
            <select
              id="master-tier"
              disabled={isExecutingPipeline}
              value={masteringTier}
              onChange={(e) =>
                setMasteringTier(
                  e.target.value as 'standard_1080p_24fps' | 'cinema_4k_60fps'
                )
              }
              className="rounded border border-zinc-700 bg-[#0B0D10] px-2 py-1 font-mono text-[11px] text-zinc-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="standard_1080p_24fps">Standard 1080p · 24fps</option>
              <option value="cinema_4k_60fps">
                4K / 60fps Cinema Master (+{totalDuration * 2} cr)
              </option>
            </select>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={qualityGuardEnabled}
              disabled={isExecutingPipeline}
              onChange={(e) => setQualityGuardEnabled(e.target.checked)}
              className="rounded border-zinc-700 bg-zinc-900 accent-emerald-500"
            />
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <span>Quality Guard</span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-400">
            <input
              type="checkbox"
              checked={simulateCriticDefectOnScene1}
              disabled={isExecutingPipeline || !qualityGuardEnabled}
              onChange={(e) => setSimulateCriticDefectOnScene1(e.target.checked)}
              className="rounded border-zinc-700 bg-zinc-900 accent-amber-500"
            />
            <span>Test Critic Auto-Heal</span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-400">
            <input
              type="checkbox"
              checked={simulateFailureOnScene2}
              disabled={isExecutingPipeline}
              onChange={(e) => setSimulateFailureOnScene2(e.target.checked)}
              className="rounded border-zinc-700 bg-zinc-900 accent-red-500"
            />
            <span>Test GPU Refund</span>
          </label>
        </div>

        <button
          type="button"
          disabled={isExecutingPipeline || scenes.length === 0}
          onClick={() => void approveAndExecute()}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 whitespace-nowrap shrink-0 transition-colors hover:bg-emerald-400 disabled:opacity-50"
        >
          {projectStatus === 'completed' || projectStatus === 'failed' ? (
            <>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Re-Run Render ({totalCredits} cr)
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Approve &amp; Render ({totalCredits} cr)
            </>
          )}
        </button>
      </footer>
    </div>
  );
}

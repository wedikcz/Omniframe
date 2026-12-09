import { Activity } from 'lucide-react';
import {
  OMNI_EXPERT_SPECS,
  type OmniExpertId,
} from '../lib/omniModelLogic';
import type { StoryboardScene } from '../lib/studioLogic';
import type { ActiveRouterTelemetry } from '../stores/useStudioStore';

interface RouterLiveWidgetProps {
  activeRouterTelemetry: ActiveRouterTelemetry | null;
  scenes: StoryboardScene[];
  isExecutingPipeline: boolean;
}

const EXPERT_SHORT_LABELS: Record<OmniExpertId, string> = {
  wan_2_2: 'Wan 2.2',
  ltx_2_5: 'LTX-2.5',
  hunyuan_video: 'Hunyuan',
  mochi_cogvideo: 'Mochi',
};

export function RouterLiveWidget({
  activeRouterTelemetry,
  scenes,
  isExecutingPipeline,
}: RouterLiveWidgetProps) {
  const routedScenes = scenes.filter((s) => Boolean(s.routerWeights));
  const fallbackScene =
    routedScenes.length > 0 ? routedScenes[routedScenes.length - 1] : null;

  const displayWeights =
    activeRouterTelemetry?.weights ?? fallbackScene?.routerWeights ?? null;
  const displayDominant =
    activeRouterTelemetry?.dominantExpert ??
    fallbackScene?.routerDominantExpert ??
    null;
  const displayTimestep =
    activeRouterTelemetry?.timestep ?? fallbackScene?.routerTimestep ?? null;
  const displaySceneTitle =
    activeRouterTelemetry?.sceneTitle ?? fallbackScene?.title ?? null;
  const displaySceneNum = activeRouterTelemetry
    ? activeRouterTelemetry.sceneIndex + 1
    : fallbackScene
      ? fallbackScene.sceneIndex + 1
      : null;
  const displayWeightSum =
    activeRouterTelemetry?.weightSum ??
    (displayWeights
      ? Number(
          (
            displayWeights.wan_2_2 +
            displayWeights.ltx_2_5 +
            displayWeights.hunyuan_video +
            displayWeights.mochi_cogvideo
          ).toFixed(4)
        )
      : 1);

  const sourceLabel =
    activeRouterTelemetry?.source === 'colab_worker'
      ? 'Colab PyTorch'
      : 'Neural Gating';

  return (
    <section
      aria-labelledby="router-live-heading"
      className="min-w-0 rounded-xl border border-zinc-800 bg-[#12161B] p-4 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Activity
            className={`h-4 w-4 shrink-0 ${
              isExecutingPipeline ? 'text-emerald-400 animate-pulse' : 'text-emerald-400'
            }`}
            aria-hidden="true"
          />
          <h2
            id="router-live-heading"
            className="font-display text-sm font-semibold text-zinc-100 truncate"
          >
            OmniExpertRouter Dynamic Softmax Weights
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-400 tabular-nums">
          <span
            className={
              isExecutingPipeline && activeRouterTelemetry
                ? 'text-emerald-400 font-semibold'
                : displayWeights
                  ? 'text-zinc-200'
                  : 'text-zinc-500'
            }
          >
            {isExecutingPipeline && activeRouterTelemetry
              ? 'LIVE STREAM'
              : displayWeights
                ? 'ROUTED'
                : 'STANDBY'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{sourceLabel}</span>
          {displayTimestep !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-zinc-200">t = {displayTimestep} / 1000</span>
            </>
          )}
        </div>
      </div>

      {/* Live Softmax Distribution */}
      {displayWeights ? (
        <div className="space-y-3 border-t border-zinc-800/80 pt-3">
          {displaySceneNum !== null && displaySceneTitle && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-zinc-300 truncate">
                <span className="font-mono text-zinc-500 mr-1.5">
                  0{displaySceneNum}
                </span>
                {displaySceneTitle}
              </span>
              <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                Softmax Sum {displayWeightSum.toFixed(4)}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {OMNI_EXPERT_SPECS.map((expert) => {
              const w = displayWeights[expert.id] ?? 0;
              const pct = (w * 100).toFixed(1);
              const isDom = displayDominant === expert.id;
              return (
                <div key={expert.id} className="min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-mono truncate ${
                        isDom ? 'font-semibold text-emerald-400' : 'text-zinc-300'
                      }`}
                    >
                      {expert.label}
                      {isDom ? ' (Primary)' : ''}
                    </span>
                    <span className="font-mono text-zinc-200 tabular-nums shrink-0">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full transition-all duration-200 ${
                        isDom ? 'bg-emerald-500' : 'bg-zinc-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, w * 100))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-zinc-800 bg-[#0B0D10] px-4 py-3 text-xs text-zinc-400">
          Click <span className="font-semibold text-zinc-200">Approve &amp; Render</span>{' '}
          below to stream real-time <code className="font-mono text-zinc-200">OmniExpertRouter</code>{' '}
          softmax gating weights across Wan 2.2, LTX-2.5, HunyuanVideo, and Mochi for each scene.
        </div>
      )}

      {/* Per-Scene Routing History */}
      {routedScenes.length > 0 && (
        <div className="border-t border-zinc-800/80 pt-3 space-y-2">
          <div className="text-[11px] font-medium text-zinc-400">
            Multi-Scene Routing Telemetry ({routedScenes.length}/{scenes.length} scenes)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800/80 text-[11px] text-zinc-500">
                  <th className="pb-1.5 pr-3 font-medium">Scene</th>
                  <th className="pb-1.5 pr-3 font-medium">Primary Expert</th>
                  <th className="pb-1.5 pr-3 text-right font-medium">Wan 2.2</th>
                  <th className="pb-1.5 pr-3 text-right font-medium">LTX-2.5</th>
                  <th className="pb-1.5 pr-3 text-right font-medium">Hunyuan</th>
                  <th className="pb-1.5 text-right font-medium">Mochi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 font-mono text-[11px] tabular-nums">
                {routedScenes.map((scene) => {
                  const rw = scene.routerWeights!;
                  const dom = scene.routerDominantExpert;
                  return (
                    <tr key={scene.id}>
                      <td className="py-1.5 pr-3 font-sans text-zinc-200 whitespace-nowrap">
                        <span className="font-mono text-zinc-500 mr-1.5">
                          0{scene.sceneIndex + 1}
                        </span>
                        {scene.title}
                      </td>
                      <td className="py-1.5 pr-3 text-emerald-400 whitespace-nowrap">
                        {dom ? EXPERT_SHORT_LABELS[dom] : '—'}
                      </td>
                      <td className="py-1.5 pr-3 text-right text-zinc-300 whitespace-nowrap">
                        {(rw.wan_2_2 * 100).toFixed(0)}%
                      </td>
                      <td className="py-1.5 pr-3 text-right text-zinc-300 whitespace-nowrap">
                        {(rw.ltx_2_5 * 100).toFixed(0)}%
                      </td>
                      <td className="py-1.5 pr-3 text-right text-zinc-300 whitespace-nowrap">
                        {(rw.hunyuan_video * 100).toFixed(0)}%
                      </td>
                      <td className="py-1.5 text-right text-zinc-300 whitespace-nowrap">
                        {(rw.mochi_cogvideo * 100).toFixed(0)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

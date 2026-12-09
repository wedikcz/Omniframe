import { useState } from 'react';
import { Download, Layers, Sliders, Sparkles } from 'lucide-react';
import {
  OMNI_EXPERT_SPECS,
  OMNI_MODEL_ARCHITECTURE_SPEC,
  computeRouterWeights,
  computeTiesMergeStats,
  type OmniExpertId,
  type RouterProbeResult,
  type SafeTensorsExportSummary,
} from '../lib/omniModelLogic';
import { useStudioStore } from '../stores/useStudioStore';

export function OmniVideoGenPanel() {
  const {
    engineSettings,
    tiesAlphas,
    tiesDensity,
    lastSafeTensorsExport,
    updateTiesParams,
    setLastSafeTensorsExport,
  } = useStudioStore();
  const activeColabUrl =
    engineSettings.mode === 'colab_tunnel' ? engineSettings.colabTunnelUrl : '';

  const [probePrompt, setProbePrompt] = useState(
    'Anamorphic 35mm stormy ocean tracking shot with realistic water physics and subtle mist'
  );
  const [timestep, setTimestep] = useState(650);
  const [routingSource, setRoutingSource] = useState<string>('local_neural_router');
  const [routerResult, setRouterResult] = useState<RouterProbeResult>(() =>
    computeRouterWeights(
      'Anamorphic 35mm stormy ocean tracking shot with realistic water physics and subtle mist',
      650
    )
  );
  const [isRouting, setIsRouting] = useState(false);

  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const tiesStats = computeTiesMergeStats(tiesAlphas, tiesDensity);

  async function handleRunRouterProbe() {
    if (!probePrompt.trim() || isRouting) return;
    setIsRouting(true);
    try {
      const resp = await fetch('/api/model/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: probePrompt.trim(),
          timestep,
          colabTunnelUrl: activeColabUrl,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as RouterProbeResult & { source?: string };
        setRouterResult(data);
        setRoutingSource(data.source ?? 'local_neural_router');
      } else {
        setRouterResult(computeRouterWeights(probePrompt, timestep));
        setRoutingSource('local_neural_router');
      }
    } catch {
      setRouterResult(computeRouterWeights(probePrompt, timestep));
      setRoutingSource('local_neural_router');
    } finally {
      setIsRouting(false);
    }
  }

  async function handleExportSafeTensors() {
    if (isExporting) return;
    setIsExporting(true);
    setExportError(null);
    try {
      const resp = await fetch('/api/model/export-safetensors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alphas: tiesAlphas,
          density: tiesDensity,
          colabTunnelUrl: activeColabUrl,
        }),
      });
      const json = (await resp.json()) as SafeTensorsExportSummary & { error?: string };
      if (!resp.ok) {
        throw new Error(json.error || `Export failed (HTTP ${resp.status})`);
      }
      setLastSafeTensorsExport(json);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Failed to export SafeTensors checkpoint.'
      );
    } finally {
      setIsExporting(false);
    }
  }

  function updateAlpha(index: 0 | 1 | 2 | 3, value: number) {
    const next: [number, number, number, number] = [...tiesAlphas] as [
      number,
      number,
      number,
      number,
    ];
    next[index] = value;
    updateTiesParams({ alphas: next });
  }

  return (
    <section
      aria-labelledby="omnivideogen-heading"
      className="min-w-0 rounded-xl border border-zinc-800 bg-[#12161B] p-4 sm:p-6 space-y-6"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <h2
              id="omnivideogen-heading"
              className="font-display text-lg font-semibold text-zinc-100"
            >
              OmniVideoGen Hybrid Neural MoE & TIES-Merging
            </h2>
          </div>
          <p className="max-w-3xl text-sm text-zinc-400">
            Custom PyTorch architecture unifying heterogeneous VAE latent spaces into a
            shared 64-channel representation, routed dynamically by{' '}
            <code className="font-mono text-zinc-200">OmniExpertRouter</code> across 4{' '}
            <code className="font-mono text-zinc-200">UnifiedDiTBlock</code> backbone
            layers and consolidated via sign-resolved TIES-Merging.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-xs text-zinc-400 tabular-nums">
            <span>{OMNI_MODEL_ARCHITECTURE_SPEC.architecture}</span>
            <span aria-hidden="true">·</span>
            <span>{OMNI_MODEL_ARCHITECTURE_SPEC.ditLayers} DiT Blocks (1024d / 16 heads)</span>
            <span aria-hidden="true">·</span>
            <span>
              {OMNI_MODEL_ARCHITECTURE_SPEC.totalParameters.toLocaleString()} Parameters
            </span>
          </div>
        </div>

        <a
          href="/api/engine/colab-file?file=omnivideogen"
          download="omni_video_gen.py"
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#0B0D10] px-3.5 py-2 font-mono text-xs font-medium text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-300 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Download omni_video_gen.py
        </a>
      </div>

      {/* Unified Latent Adapter Matrix */}
      <div className="overflow-x-auto border-t border-zinc-800/80 pt-5">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-800 text-zinc-400">
              <th className="pb-2.5 pr-4 font-medium">Expert Branch</th>
              <th className="pb-2.5 pr-4 font-medium">Specialty</th>
              <th className="pb-2.5 pr-4 text-right font-medium">VAE Channels</th>
              <th className="pb-2.5 text-right font-medium">Unified Latent</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60">
            {OMNI_EXPERT_SPECS.map((expert) => (
              <tr key={expert.id}>
                <td className="py-2.5 pr-4 font-mono text-zinc-100 whitespace-nowrap">
                  {expert.label} ({expert.id})
                </td>
                <td className="py-2.5 pr-4 text-zinc-400">{expert.specialty}</td>
                <td className="py-2.5 pr-4 text-right font-mono text-zinc-300 tabular-nums whitespace-nowrap">
                  {expert.vaeInChannels} ch
                </td>
                <td className="py-2.5 text-right font-mono text-emerald-400 tabular-nums whitespace-nowrap">
                  {expert.unifiedChannels} ch
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Two-Column Controls: Neural Router Probe & TIES-Merging SafeTensors Export */}
      <div className="grid grid-cols-1 gap-8 border-t border-zinc-800/80 pt-6 lg:grid-cols-2">
        {/* Left: OmniExpertRouter Live Probe */}
        <div className="min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <Sparkles className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              OmniExpertRouter Softmax Probe
            </h3>
            <span className="font-mono text-xs text-zinc-400">
              {routingSource === 'colab_worker' ? 'Colab PyTorch' : 'Neural Gating'}
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="omni-router-prompt"
                className="mb-1 block text-xs font-medium text-zinc-400"
              >
                Scene Conditioning Prompt
              </label>
              <input
                id="omni-router-prompt"
                type="text"
                value={probePrompt}
                onChange={(e) => setProbePrompt(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-[180px] flex-1">
                <label
                  htmlFor="omni-router-timestep"
                  className="mb-1 flex items-center justify-between text-xs text-zinc-400"
                >
                  <span>Diffusion Timestep (t)</span>
                  <span className="font-mono text-zinc-200 tabular-nums">{timestep} / 1000</span>
                </label>
                <input
                  id="omni-router-timestep"
                  type="range"
                  min={0}
                  max={1000}
                  step={10}
                  value={timestep}
                  onChange={(e) => setTimestep(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>

              <button
                type="button"
                disabled={isRouting || !probePrompt.trim()}
                onClick={() => void handleRunRouterProbe()}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isRouting ? 'Computing...' : 'Compute Softmax Weights'}
              </button>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            {OMNI_EXPERT_SPECS.map((expert) => {
              const w = routerResult.weights[expert.id as OmniExpertId] ?? 0;
              const pct = (w * 100).toFixed(1);
              const isDom = routerResult.dominantExpert === expert.id;
              return (
                <div key={expert.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={`font-mono ${
                        isDom ? 'font-semibold text-emerald-400' : 'text-zinc-300'
                      }`}
                    >
                      {expert.label}
                      {isDom ? ' (Primary)' : ''}
                    </span>
                    <span className="font-mono text-zinc-200 tabular-nums">{pct}%</span>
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
            <div className="flex justify-between pt-1 font-mono text-xs text-zinc-400 tabular-nums">
              <span>Softmax Sum</span>
              <span>{routerResult.weightSum.toFixed(4)}</span>
            </div>
          </div>
        </div>

        {/* Right: TIES-Merging & SafeTensors Export */}
        <div className="min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <Sliders className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              TIES-Merging & SafeTensors Export
            </h3>
            <span className="font-mono text-xs text-zinc-400 tabular-nums">
              Trimmed: {tiesStats.trimmedParamPercent}% · Consensus: {tiesStats.estimatedConsensusPercent}%
            </span>
          </div>

          <div>
            <label
              htmlFor="ties-density-slider"
              className="mb-1 flex items-center justify-between text-xs text-zinc-400"
            >
              <span>TIES Retention Density</span>
              <span className="font-mono text-zinc-200 tabular-nums">
                {tiesDensity.toFixed(2)}
              </span>
            </label>
            <input
              id="ties-density-slider"
              type="range"
              min={0.1}
              max={1.0}
              step={0.05}
              value={tiesDensity}
              onChange={(e) => updateTiesParams({ density: Number(e.target.value) })}
              className="w-full accent-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {OMNI_EXPERT_SPECS.map((expert, idx) => (
              <div key={expert.id}>
                <label
                  htmlFor={`ties-alpha-${expert.id}`}
                  className="mb-1 block truncate font-mono text-[11px] text-zinc-400"
                >
                  α {expert.id}
                </label>
                <input
                  id={`ties-alpha-${expert.id}`}
                  type="number"
                  min={0}
                  max={2}
                  step={0.05}
                  value={tiesAlphas[idx]}
                  onChange={(e) =>
                    updateAlpha(idx as 0 | 1 | 2 | 3, Number(e.target.value) || 0)
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-[#0B0D10] px-2.5 py-1.5 font-mono text-xs text-zinc-100 tabular-nums focus:border-emerald-500 focus:outline-none"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => void handleExportSafeTensors()}
              className="rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isExporting ? 'Exporting SafeTensors...' : 'Export .safetensors Checkpoint'}
            </button>

            {lastSafeTensorsExport && (
              <a
                href={lastSafeTensorsExport.downloadUrl}
                download={lastSafeTensorsExport.filename}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3.5 py-2 font-mono text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download {lastSafeTensorsExport.filename}
              </a>
            )}
          </div>

          {exportError && (
            <p role="alert" className="text-xs text-red-400">
              {exportError}
            </p>
          )}

          {lastSafeTensorsExport && (
            <div
              role="status"
              className="border-t border-zinc-800/80 pt-3 font-mono text-xs text-zinc-300 space-y-1 tabular-nums"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-emerald-400">
                  Exported {lastSafeTensorsExport.filename}
                </span>
                <span>
                  {lastSafeTensorsExport.tensorCount} tensors ·{' '}
                  {lastSafeTensorsExport.sizeBytes.toLocaleString()} B
                </span>
              </div>
              <div className="truncate text-[11px] text-zinc-500">
                SHA-256: {lastSafeTensorsExport.sha256}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

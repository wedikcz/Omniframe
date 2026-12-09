import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Download,
  Filter,
  FlaskConical,
  Layers,
  Maximize2,
  Search,
  Sliders,
} from 'lucide-react';
import {
  OMNI_EXPERT_SPECS,
  OMNI_MODEL_ARCHITECTURE_SPEC,
  OMNI_PYTORCH_STATE_LAYERS,
  computeTiesMergeStats,
  inspectOmniTensorShapes,
  type ArchitectureNodeId,
  type OmniExpertId,
  type SafeTensorsExportSummary,
} from '../lib/omniModelLogic';
import { useStudioStore } from '../stores/useStudioStore';

function formatShape(shape: number[]): string {
  return `[${shape.join(', ')}]`;
}

interface DiskSafeTensorsInspection {
  sizeBytes: number;
  sha256: string;
  tensorCount: number;
  metadata: Record<string, string>;
}

interface ArchitectureInspectorPanelProps {
  inModal?: boolean;
}

export function ArchitectureInspectorPanel({
  inModal = false,
}: ArchitectureInspectorPanelProps) {
  const {
    engineSettings,
    tiesPresets,
    activeTiesPresetId,
    tiesAlphas,
    tiesDensity,
    lastSafeTensorsExport,
    selectTiesPreset,
    updateTiesParams,
    setLastSafeTensorsExport,
    setEngineSettingsOpen,
    setArchitectureModalOpen,
  } = useStudioStore();

  const [selectedNode, setSelectedNode] =
    useState<ArchitectureNodeId>('LatentAdapter');
  const [batchSize, setBatchSize] = useState(1);
  const [frames, setFrames] = useState(4);
  const [spatialSize, setSpatialSize] = useState(32);
  const [activeExperts, setActiveExperts] = useState<OmniExpertId[]>([
    'wan_2_2',
    'ltx_2_5',
    'hunyuan_video',
    'mochi_cogvideo',
  ]);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [diskInspection, setDiskInspection] =
    useState<DiskSafeTensorsInspection | null>(null);
  const [showAllLayers, setShowAllLayers] = useState(false);
  const [layerGroupFilter, setLayerGroupFilter] = useState<string>('ALL');
  const [layerSearch, setLayerSearch] = useState('');

  const pipeline = inspectOmniTensorShapes({
    batchSize,
    frames,
    height: spatialSize,
    width: spatialSize,
    activeExperts,
  });

  const tiesStats = computeTiesMergeStats(tiesAlphas, tiesDensity);

  const archNodes: Array<{
    id: ArchitectureNodeId;
    title: string;
    subtitle: string;
    shapeHint: string;
  }> = [
    {
      id: 'LatentAdapter',
      title: 'LatentAdapter',
      subtitle: 'Conv3d(C_in -> 64) + GroupNorm(8, 64) + SiLU',
      shapeHint: `[${batchSize}, 16|128|12, ${frames}, ${spatialSize}, ${spatialSize}] -> [${batchSize}, 64, ${frames}, ${spatialSize}, ${spatialSize}]`,
    },
    {
      id: 'OmniExpertRouter',
      title: 'OmniExpertRouter',
      subtitle: 'MLP(4097 -> 512 -> 128 -> 4) + Softmax',
      shapeHint: `[${batchSize}, 77, 4096] + t -> [${batchSize}, 4]`,
    },
    {
      id: 'UnifiedDiTBlock',
      title: 'UnifiedDiTBlock × 4',
      subtitle: 'token_proj(64->1024) + MHA(16h) + MLP',
      shapeHint: `[${batchSize}, ${pipeline.sequenceLength}, 1024]`,
    },
    {
      id: 'TiesMerging',
      title: 'TIES-Merging',
      subtitle: 'Trim + Sign Election + Disjoint Mean',
      shapeHint: `density=${tiesDensity.toFixed(2)} · ${OMNI_PYTORCH_STATE_LAYERS.length} layers`,
    },
  ];

  function toggleExpert(id: OmniExpertId) {
    setActiveExperts((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((e) => e !== id) : prev;
      }
      return [...prev, id];
    });
  }

  function updateAlpha(idx: 0 | 1 | 2 | 3, value: number) {
    const next: [number, number, number, number] = [...tiesAlphas] as [
      number,
      number,
      number,
      number,
    ];
    next[idx] = Math.max(0, Math.min(2, value));
    updateTiesParams({ alphas: next });
  }

  async function handleExportAndAuditWeights() {
    if (isExporting) return;
    setIsExporting(true);
    setExportError(null);
    try {
      const colabTunnelUrl =
        engineSettings.mode === 'colab_tunnel' ? engineSettings.colabTunnelUrl : '';
      const resp = await fetch('/api/model/export-safetensors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alphas: tiesAlphas,
          density: tiesDensity,
          colabTunnelUrl,
        }),
      });
      const json = (await resp.json()) as SafeTensorsExportSummary & {
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(json.error || `SafeTensors export failed (HTTP ${resp.status})`);
      }
      setLastSafeTensorsExport(json);

      // Verify serialized binary checkpoint directly on disk
      const inspectResp = await fetch('/api/model/inspect-weights');
      if (inspectResp.ok) {
        const inspectJson = (await inspectResp.json()) as DiskSafeTensorsInspection;
        setDiskInspection(inspectJson);
      }
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Failed to export & audit SafeTensors weights.'
      );
    } finally {
      setIsExporting(false);
    }
  }

  const filteredStages =
    selectedNode === 'TiesMerging'
      ? pipeline.stages
      : pipeline.stages.filter((s) => s.nodeId === selectedNode);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-zinc-800 bg-[#12161B] p-4">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-zinc-100">
              OmniVideoGenModel PyTorch Graph &amp; Tensor Inspector
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Inspect exact tensor dimensions across{' '}
            <code className="font-mono text-zinc-200">LatentAdapter</code>,{' '}
            <code className="font-mono text-zinc-200">OmniExpertRouter</code>, and{' '}
            <code className="font-mono text-zinc-200">UnifiedDiTBlock</code>, and tune
            TIES-Merging presets.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-0.5 font-mono text-[11px] text-zinc-400 tabular-nums">
            <span>{OMNI_MODEL_ARCHITECTURE_SPEC.architecture}</span>
            <span aria-hidden="true">·</span>
            <span>{pipeline.activeExpertCount}/4 Experts Active</span>
            <span aria-hidden="true">·</span>
            <span>SeqLen {pipeline.sequenceLength.toLocaleString()} tokens</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-400">
              Est. {pipeline.totalActivationFp16Mb} MB fp16 activations
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!inModal && (
            <button
              type="button"
              onClick={() => setArchitectureModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#0B0D10] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-300 whitespace-nowrap"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              Pop Out Modal
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (inModal) setArchitectureModalOpen(false);
              setEngineSettingsOpen(true, 'ties');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#0B0D10] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-300 whitespace-nowrap"
          >
            <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
            Manage Presets in Engine Settings
          </button>
        </div>
      </div>

      {/* Interactive Architecture Node Pipeline */}
      <div
        role="group"
        aria-label="PyTorch model architecture modules"
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        {archNodes.map((node, index) => {
          const active = selectedNode === node.id;
          return (
            <button
              key={node.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedNode(node.id)}
              className={`flex min-w-0 flex-col justify-between rounded-xl border p-3.5 text-left transition-colors ${
                active
                  ? 'border-emerald-500/70 bg-emerald-500/10 text-zinc-100'
                  : 'border-zinc-800 bg-[#12161B] text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold">
                  0{index + 1}. {node.title}
                </span>
                {index < archNodes.length - 1 && (
                  <ArrowRight className="h-3.5 w-3.5 text-zinc-500 shrink-0" aria-hidden="true" />
                )}
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">{node.subtitle}</p>
              <div className="mt-2 truncate font-mono text-[11px] text-emerald-400 tabular-nums">
                {node.shapeHint}
              </div>
            </button>
          );
        })}
      </div>

      {/* Interactive Tensor Dimension & Expert Controls */}
      <div className="rounded-xl border border-zinc-800 bg-[#12161B] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
            <Cpu className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            Tensor Shape &amp; Activation Memory Inspector
          </h3>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 text-zinc-400">
              <span>Batch (B)</span>
              <select
                aria-label="Batch size B"
                value={batchSize}
                onChange={(e) => setBatchSize(Number(e.target.value))}
                className="rounded border border-zinc-700 bg-[#0B0D10] px-2 py-1 font-mono text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
              >
                {[1, 2, 4].map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-zinc-400">
              <span>Latent T</span>
              <select
                aria-label="Latent frames T"
                value={frames}
                onChange={(e) => setFrames(Number(e.target.value))}
                className="rounded border border-zinc-700 bg-[#0B0D10] px-2 py-1 font-mono text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
              >
                {[4, 8, 12, 16].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-zinc-400">
              <span>Grid H×W</span>
              <select
                aria-label="Spatial latent size H by W"
                value={spatialSize}
                onChange={(e) => setSpatialSize(Number(e.target.value))}
                className="rounded border border-zinc-700 bg-[#0B0D10] px-2 py-1 font-mono text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
              >
                {[16, 32, 48, 64].map((s) => (
                  <option key={s} value={s}>
                    {s}×{s}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* Active Experts Checkboxes (Partial VRAM Simulation) */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-zinc-800/80 pt-3 text-xs">
          <span className="text-zinc-400">Loaded Experts (VRAM Mask):</span>
          {OMNI_EXPERT_SPECS.map((expert) => {
            const checked = activeExperts.includes(expert.id);
            return (
              <label
                key={expert.id}
                className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-zinc-200"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleExpert(expert.id)}
                  className="rounded border-zinc-700 bg-zinc-900 accent-emerald-500"
                />
                <span>{expert.id}</span>
              </label>
            );
          })}
        </div>

        {/* Tensor Shape Table */}
        <div className="overflow-x-auto border-t border-zinc-800/80 pt-3">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400">
                <th className="pb-2 pr-4 font-medium">Module Stage</th>
                <th className="pb-2 pr-4 font-medium">Input Shape</th>
                <th className="pb-2 pr-4 font-medium">Output Shape</th>
                <th className="pb-2 text-right font-medium">fp16 Mem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {filteredStages.map((stage) => (
                <tr key={stage.id}>
                  <td className="py-2.5 pr-4">
                    <div className="font-mono font-medium text-zinc-100">
                      {stage.stageLabel}
                    </div>
                    <div className="text-[11px] text-zinc-400">{stage.moduleSignature}</div>
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-zinc-300 tabular-nums whitespace-nowrap">
                    {formatShape(stage.inputShape)}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-emerald-400 tabular-nums whitespace-nowrap">
                    {formatShape(stage.outputShape)}
                  </td>
                  <td className="py-2.5 text-right font-mono text-zinc-200 tabular-nums whitespace-nowrap">
                    {stage.fp16Mb.toFixed(2)} MB
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Synchronized TIES-Merging Controls & SafeTensors Export */}
      <div className="rounded-xl border border-zinc-800 bg-[#12161B] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-zinc-100">
            TIES-Merging Preset &amp; Weights Consolidation
          </h3>
          <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
            Trimmed: {tiesStats.trimmedParamPercent}% · Sign Consensus: {tiesStats.estimatedConsensusPercent}%
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="arch-ties-preset"
              className="mb-1 block text-xs text-zinc-400"
            >
              Active TIES-Merging Preset
            </label>
            <select
              id="arch-ties-preset"
              value={activeTiesPresetId}
              onChange={(e) => selectTiesPreset(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
            >
              {tiesPresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="arch-ties-density"
              className="mb-1 flex items-center justify-between text-xs text-zinc-400"
            >
              <span>Density Threshold</span>
              <span className="font-mono text-zinc-200 tabular-nums">
                {tiesDensity.toFixed(2)}
              </span>
            </label>
            <input
              id="arch-ties-density"
              type="range"
              min={0.1}
              max={1.0}
              step={0.05}
              value={tiesDensity}
              onChange={(e) =>
                updateTiesParams({ density: Number(e.target.value) })
              }
              className="w-full accent-emerald-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {OMNI_EXPERT_SPECS.map((expert, idx) => (
            <div key={expert.id}>
              <label
                htmlFor={`arch-alpha-${expert.id}`}
                className="mb-1 block truncate font-mono text-[11px] text-zinc-400"
              >
                α {expert.id}
              </label>
              <input
                id={`arch-alpha-${expert.id}`}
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
            onClick={() => void handleExportAndAuditWeights()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 whitespace-nowrap"
          >
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            {isExporting
              ? 'Merging & Auditing Tensors...'
              : 'Test TIES-Merging & Export .safetensors'}
          </button>

          {lastSafeTensorsExport && (
            <a
              href={lastSafeTensorsExport.downloadUrl}
              download={lastSafeTensorsExport.filename}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3 py-2 font-mono text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download {lastSafeTensorsExport.filename} ({lastSafeTensorsExport.sizeBytes.toLocaleString()} B)
            </a>
          )}
        </div>

        {exportError && (
          <p role="alert" className="text-xs text-red-400">
            {exportError}
          </p>
        )}

        {/* Direct TIES-Merging Tensor & Open-Model Weight Audit */}
        {lastSafeTensorsExport?.tiesAudit && (
          <div
            role="status"
            aria-label="TIES-Merging Open Weights Audit"
            className="border-t border-zinc-800/80 pt-4 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                {lastSafeTensorsExport.tiesAudit.allOpenModelsUsed &&
                lastSafeTensorsExport.tiesAudit.allLayersCovered ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span className="text-emerald-300">
                      All 4 Open Models &amp; {lastSafeTensorsExport.tiesAudit.coveredPyTorchLayers}/
                      {lastSafeTensorsExport.tiesAudit.totalPyTorchLayers} PyTorch Layers Merged
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
                    <span className="text-amber-300">
                      Partial Expert Blend — One or more open models have α = 0
                    </span>
                  </>
                )}
              </div>

              <div className="font-mono text-[11px] text-zinc-400 tabular-nums">
                {lastSafeTensorsExport.tiesAudit.serializedTensorCount} SafeTensors · Mean Consensus{' '}
                {lastSafeTensorsExport.tiesAudit.meanSignConsensusPct}% · ΔL2{' '}
                {lastSafeTensorsExport.tiesAudit.totalDeltaL2}
              </div>
            </div>

            {/* Per-Open-Model Contribution Grid */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {lastSafeTensorsExport.tiesAudit.perExpert.map((exp) => (
                <div
                  key={exp.id}
                  className={`rounded-lg border p-2.5 text-xs ${
                    exp.active
                      ? 'border-emerald-500/40 bg-emerald-500/5'
                      : 'border-amber-500/40 bg-amber-500/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono">
                    <span className="font-semibold text-zinc-100 truncate">{exp.label}</span>
                    <span
                      className={
                        exp.active ? 'text-emerald-400 text-[11px]' : 'text-amber-300 text-[11px]'
                      }
                    >
                      {exp.active ? `${exp.sharePct}%` : 'α=0'}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-zinc-400 tabular-nums">
                    {exp.vaeInChannels}ch→64ch · ‖W‖₂ {exp.adapterL2Norm} · Δ {exp.adapterDeltaL2}
                  </div>
                </div>
              ))}
            </div>

            {/* Verified Disk SafeTensors Binary Readout */}
            {diskInspection && (
              <div className="rounded-lg border border-zinc-800 bg-[#0B0D10] px-3 py-2 font-mono text-[11px] text-zinc-400 tabular-nums flex flex-wrap items-center justify-between gap-2">
                <span>
                  Disk Verified: {diskInspection.tensorCount} tensors · Mode:{' '}
                  <span className="text-zinc-200">
                    {diskInspection.metadata.checkpoint_mode ?? 'full_native'}
                  </span>
                </span>
                <span className="truncate">SHA-256: {diskInspection.sha256}</span>
              </div>
            )}

            {/* Direct Tensor Inspection Table Controls & Readout */}
            {(() => {
              const audit = lastSafeTensorsExport.tiesAudit;
              const sourcePool = showAllLayers && audit.allLayers ? audit.allLayers : audit.layerSamples;
              const searchLower = layerSearch.trim().toLowerCase();
              const displayedLayers = sourcePool.filter((sample) => {
                const matchesGroup =
                  layerGroupFilter === 'ALL' || sample.moduleGroup === layerGroupFilter;
                const matchesSearch =
                  !searchLower || sample.name.toLowerCase().includes(searchLower);
                return matchesGroup && matchesSearch;
              });

              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-200">
                        {showAllLayers
                          ? `All 76 PyTorch Layers (${displayedLayers.length} shown)`
                          : `Key Checkpoint Samples (${displayedLayers.length} shown)`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAllLayers((v) => !v)}
                        className={`rounded-md px-2.5 py-1 font-mono text-[11px] transition-colors ${
                          showAllLayers
                            ? 'border border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                            : 'border border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-zinc-100'
                        }`}
                      >
                        {showAllLayers ? 'Showing All 76 Layers' : 'View All 76 PyTorch Layers'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#0B0D10] px-2.5 py-1 text-xs">
                        <Filter className="h-3 w-3 text-zinc-500" aria-hidden="true" />
                        <label htmlFor="layer-group-filter" className="sr-only">
                          Module Group
                        </label>
                        <select
                          id="layer-group-filter"
                          value={layerGroupFilter}
                          onChange={(e) => setLayerGroupFilter(e.target.value)}
                          className="bg-transparent font-mono text-[11px] text-zinc-200 focus:outline-none"
                        >
                          <option value="ALL">All Groups</option>
                          <option value="LatentAdapter">LatentAdapter (16)</option>
                          <option value="OmniExpertRouter">OmniExpertRouter (8)</option>
                          <option value="TokenProj">TokenProj (2)</option>
                          <option value="UnifiedDiTBlock">UnifiedDiTBlock (48)</option>
                          <option value="OutputHead">OutputHead (2)</option>
                        </select>
                      </div>

                      <div className="relative">
                        <label htmlFor="layer-search-input" className="sr-only">
                          Search PyTorch Tensor Key
                        </label>
                        <Search
                          className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-zinc-500"
                          aria-hidden="true"
                        />
                        <input
                          id="layer-search-input"
                          type="text"
                          value={layerSearch}
                          onChange={(e) => setLayerSearch(e.target.value)}
                          placeholder="Search tensor key..."
                          className="w-36 sm:w-44 rounded-lg border border-zinc-800 bg-[#0B0D10] pl-7 pr-2.5 py-1 font-mono text-[11px] text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto max-h-80 overflow-y-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="sticky top-0 bg-[#12161B]">
                        <tr className="border-b border-zinc-800 text-[11px] text-zinc-400">
                          <th className="pb-2 pr-3 font-medium">PyTorch Tensor Key</th>
                          <th className="pb-2 pr-3 font-medium">Target Shape</th>
                          <th className="pb-2 pr-3 text-right font-medium">‖W‖₂ Norm</th>
                          <th className="pb-2 pr-3 text-right font-medium">ΔL2 Merge</th>
                          <th className="pb-2 pr-3 text-right font-medium">Kept Δ</th>
                          <th className="pb-2 text-right font-medium">Sign Agree</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/60 font-mono text-[11px] tabular-nums">
                        {displayedLayers.map((sample) => (
                          <tr key={sample.name} className="hover:bg-zinc-900/50">
                            <td className="py-2 pr-3 text-zinc-200 whitespace-nowrap">
                              <span className="mr-1.5 text-[10px] text-zinc-500">
                                [{sample.moduleGroup}]
                              </span>
                              {sample.name}
                            </td>
                            <td className="py-2 pr-3 text-zinc-400 whitespace-nowrap">
                              {formatShape(sample.targetPyTorchShape)}
                            </td>
                            <td className="py-2 pr-3 text-right text-zinc-200 whitespace-nowrap">
                              {sample.l2Norm.toFixed(3)}
                            </td>
                            <td className="py-2 pr-3 text-right text-emerald-400 whitespace-nowrap">
                              {sample.deltaL2Norm.toFixed(3)}
                            </td>
                            <td className="py-2 pr-3 text-right text-zinc-300 whitespace-nowrap">
                              {sample.keptDeltaPct.toFixed(1)}%
                            </td>
                            <td className="py-2 text-right text-zinc-300 whitespace-nowrap">
                              {sample.signConsensusPct.toFixed(1)}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
}

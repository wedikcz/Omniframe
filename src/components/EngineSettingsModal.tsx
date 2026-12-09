import { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Cloud,
  Copy,
  Cpu,
  Download,
  Layers,
  Plus,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import {
  type ComputeBackendMode,
  type EnginePingResult,
} from '../lib/engineAdapters';
import {
  OMNI_EXPERT_SPECS,
  computeTiesMergeStats,
  type SafeTensorsExportSummary,
} from '../lib/omniModelLogic';
import { useStudioStore } from '../stores/useStudioStore';

const COLAB_RUN_CMD = 'python engine/launch_colab.py';

export function EngineSettingsModal() {
  const {
    engineSettings,
    engineSettingsOpen,
    engineSettingsTab,
    setEngineSettingsOpen,
    setEngineSettingsTab,
    updateEngineSettings,
    tiesPresets,
    activeTiesPresetId,
    tiesAlphas,
    tiesDensity,
    lastSafeTensorsExport,
    selectTiesPreset,
    updateTiesParams,
    saveCustomTiesPreset,
    deleteCustomTiesPreset,
    setLastSafeTensorsExport,
  } = useStudioStore();

  const modalTab = engineSettingsTab;
  const setModalTab = setEngineSettingsTab;
  const [hasServerHfToken, setHasServerHfToken] = useState(false);
  const [pinging, setPinging] = useState(false);
  const [pingResult, setPingResult] = useState<EnginePingResult | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    if (!engineSettingsOpen) return;
    let active = true;
    fetch('/api/engine/status')
      .then((r) => r.json())
      .then((data: { hasServerHfToken?: boolean }) => {
        if (active) setHasServerHfToken(Boolean(data.hasServerHfToken));
      })
      .catch(() => {
        // ignore status check error
      });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEngineSettingsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [engineSettingsOpen, setEngineSettingsOpen]);

  if (!engineSettingsOpen) return null;

  async function handlePing() {
    if (engineSettings.mode === 'local_sim' || pinging) return;
    setPinging(true);
    setPingResult(null);
    const url =
      engineSettings.mode === 'hf_gradio_space'
        ? engineSettings.gradioSpaceUrl
        : engineSettings.colabTunnelUrl;

    try {
      const resp = await fetch('/api/engine/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: engineSettings.mode,
          url,
          apiName: engineSettings.gradioApiName,
        }),
      });
      const data = (await resp.json()) as EnginePingResult;
      setPingResult(data);
    } catch (err) {
      setPingResult({
        ok: false,
        mode: engineSettings.mode,
        targetUrl: url,
        latencyMs: 0,
        engine: 'OmniEngine Adapter',
        cudaAvailable: false,
        gpuName: null,
        hasServerHfToken,
        message: err instanceof Error ? err.message : 'Network error pinging compute host.',
      });
    } finally {
      setPinging(false);
    }
  }

  function handleSelectMode(mode: ComputeBackendMode) {
    setPingResult(null);
    updateEngineSettings({ mode });
  }

  async function handleCopyLaunchCmd() {
    try {
      await navigator.clipboard.writeText(COLAB_RUN_CMD);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  function handleUpdateAlpha(index: 0 | 1 | 2 | 3, value: number) {
    const next: [number, number, number, number] = [...tiesAlphas] as [
      number,
      number,
      number,
      number,
    ];
    next[index] = Math.max(0, Math.min(2, Number.isFinite(value) ? value : 0));
    updateTiesParams({ alphas: next });
  }

  function handleSavePreset() {
    const trimmed = newPresetName.trim();
    if (!trimmed) return;
    saveCustomTiesPreset(trimmed);
    setNewPresetName('');
  }

  async function handleExportWeights() {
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
      const json = (await resp.json()) as SafeTensorsExportSummary & { error?: string };
      if (!resp.ok) {
        throw new Error(json.error || `Export failed (HTTP ${resp.status})`);
      }
      setLastSafeTensorsExport(json);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Failed to export SafeTensors weights.'
      );
    } finally {
      setIsExporting(false);
    }
  }

  const activePreset = tiesPresets.find((p) => p.id === activeTiesPresetId);
  const tiesStats = computeTiesMergeStats(tiesAlphas, tiesDensity);

  const modeOptions: Array<{
    id: ComputeBackendMode;
    title: string;
    subtitle: string;
    icon: typeof Cpu;
  }> = [
    {
      id: 'local_sim',
      title: 'Local Simulator',
      subtitle: 'Instant built-in fallback',
      icon: Cpu,
    },
    {
      id: 'hf_gradio_space',
      title: 'HF Gradio Space',
      subtitle: 'Free ZeroGPU Queue API',
      icon: Cloud,
    },
    {
      id: 'colab_tunnel',
      title: 'Google Colab / Tunnel',
      subtitle: 'T4 GPU via cloudflared / ngrok',
      icon: Terminal,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) setEngineSettingsOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="engine-settings-title"
        className="flex w-full max-w-2xl max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#12161B] shadow-2xl"
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-800/90 px-6 py-4">
          <div className="min-w-0">
            <h2
              id="engine-settings-title"
              className="font-display text-base font-semibold text-zinc-100"
            >
              Engine Settings
            </h2>
            <p className="text-xs text-zinc-400">
              Configure compute adapters, TIES-Merging presets, and custom SafeTensors exports.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Engine Settings"
            onClick={() => setEngineSettingsOpen(false)}
            className="rounded-lg border border-zinc-800 bg-[#0B0D10] p-1.5 text-zinc-400 hover:text-zinc-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Segmented Modal Tabs */}
        <div className="shrink-0 border-b border-zinc-800/80 px-6 py-2.5 bg-[#0E1116]">
          <div
            role="tablist"
            aria-label="Engine Settings sections"
            className="inline-flex rounded-lg border border-zinc-800 bg-[#0B0D10] p-1 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={modalTab === 'compute'}
              onClick={() => setModalTab('compute')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                modalTab === 'compute'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Compute Adapters
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={modalTab === 'ties'}
              onClick={() => setModalTab('ties')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                modalTab === 'ties'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Layers className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              TIES-Merging &amp; Weights
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto space-y-5 p-6">
          {modalTab === 'compute' && (
            <>
              {/* Compute Mode Picker */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {modeOptions.map((opt) => {
              const Icon = opt.icon;
              const active = engineSettings.mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectMode(opt.id)}
                  className={`flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-emerald-500/70 bg-emerald-500/10 text-zinc-100'
                      : 'border-zinc-800 bg-[#0B0D10] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${active ? 'text-emerald-400' : 'text-zinc-500'}`}
                    aria-hidden="true"
                  />
                  <span className="mt-1 text-xs font-semibold">{opt.title}</span>
                  <span className="text-[11px] text-zinc-400">{opt.subtitle}</span>
                </button>
              );
            })}
          </div>

          {/* Local Simulator Details */}
          {engineSettings.mode === 'local_sim' && (
            <div className="rounded-xl border border-zinc-800 bg-[#0B0D10] p-4 text-xs leading-relaxed text-zinc-300">
              Using built-in OmniEngine local synthesizer for instant storyboard animatics, 4-Track
              DAW playback, Brand Kit compositing, and atomic credit ledger verification without
              external GPUs.
            </div>
          )}

          {/* Hugging Face Gradio Space Adapter */}
          {engineSettings.mode === 'hf_gradio_space' && (
            <div className="space-y-4 rounded-xl border border-zinc-800 bg-[#0B0D10] p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="gradio-space-url"
                    className="mb-1 block text-xs font-medium text-zinc-400"
                  >
                    Hugging Face Space URL or Slug
                  </label>
                  <input
                    id="gradio-space-url"
                    type="text"
                    value={engineSettings.gradioSpaceUrl}
                    onChange={(e) =>
                      updateEngineSettings({ gradioSpaceUrl: e.target.value })
                    }
                    placeholder="https://huggingface.co/spaces/Lightricks/ltx-video-distilled"
                    className="w-full rounded-lg border border-zinc-800 bg-[#12161B] px-3 py-2 font-mono text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="gradio-api-name"
                    className="mb-1 block text-xs font-medium text-zinc-400"
                  >
                    Gradio API Endpoint
                  </label>
                  <input
                    id="gradio-api-name"
                    type="text"
                    value={engineSettings.gradioApiName}
                    onChange={(e) =>
                      updateEngineSettings({ gradioApiName: e.target.value })
                    }
                    placeholder="/predict"
                    className="w-full rounded-lg border border-zinc-800 bg-[#12161B] px-3 py-2 font-mono text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 pt-3">
                <div className="text-xs text-zinc-400">
                  Server <code className="font-mono text-zinc-200">HF_TOKEN</code>:{' '}
                  <span
                    className={
                      hasServerHfToken ? 'font-mono text-emerald-400' : 'font-mono text-amber-300'
                    }
                  >
                    {hasServerHfToken
                      ? 'Active (higher ZeroGPU rate limits)'
                      : 'Not set in .env (anonymous ZeroGPU queue)'}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={pinging || !engineSettings.gradioSpaceUrl.trim()}
                  onClick={() => void handlePing()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                  {pinging ? 'Pinging Space...' : 'Test Connection'}
                </button>
              </div>
            </div>
          )}

          {/* Google Colab / Tunnel Mode */}
          {engineSettings.mode === 'colab_tunnel' && (
            <div className="space-y-4">
              <div className="space-y-3 rounded-xl border border-zinc-800 bg-[#0B0D10] p-4">
                <div>
                  <label
                    htmlFor="colab-tunnel-url"
                    className="mb-1 block text-xs font-medium text-zinc-400"
                  >
                    Cloudflare / ngrok Tunnel URL (Port 8000)
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="colab-tunnel-url"
                      type="url"
                      value={engineSettings.colabTunnelUrl}
                      onChange={(e) =>
                        updateEngineSettings({ colabTunnelUrl: e.target.value })
                      }
                      placeholder="https://example-tunnel.trycloudflare.com"
                      className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-[#12161B] px-3 py-2 font-mono text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={pinging || !engineSettings.colabTunnelUrl.trim()}
                      onClick={() => void handlePing()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 whitespace-nowrap shrink-0 hover:bg-emerald-400 disabled:opacity-50"
                    >
                      <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                      {pinging ? 'Pinging...' : 'Test Connection'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Ready-to-Run Colab Launcher Box */}
              <div className="space-y-3 rounded-xl border border-zinc-800 bg-[#0B0D10] p-4">
                <div>
                  <h3 className="text-xs font-semibold text-zinc-100">
                    Ready-to-Run Google Colab T4 Launcher
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Installs dependencies, downloads <code className="font-mono">cloudflared</code>,
                    starts FastAPI on port 8000, and prints your live{' '}
                    <code className="font-mono text-emerald-400">trycloudflare.com</code> URL.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href="/api/engine/colab-file?file=notebook"
                    download="colab_worker.ipynb"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download colab_worker.ipynb
                  </a>

                  <a
                    href="/api/engine/colab-file?file=script"
                    download="launch_colab.py"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download launch_colab.py
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleCopyLaunchCmd()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#12161B] px-3 py-2 font-mono text-xs text-zinc-300 hover:bg-zinc-800"
                  >
                    {copiedCmd ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {copiedCmd ? 'Copied!' : COLAB_RUN_CMD}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Ping Diagnostic Result */}
          {pingResult && (
            <div
              role="status"
              className={`rounded-xl border p-3.5 text-xs ${
                pingResult.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-red-500/40 bg-red-500/10 text-red-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                <span className="font-semibold">
                  {pingResult.ok ? 'CONNECTED' : 'CONNECTION FAILED'} · {pingResult.engine}
                </span>
                <span className="tabular-nums">{pingResult.latencyMs}ms</span>
              </div>
              <p className="mt-1 text-xs opacity-90">{pingResult.message}</p>
            </div>
          )}
            </>
          )}

          {modalTab === 'ties' && (
            <div className="space-y-4">
              {/* Preset Selector & Custom Preset Actions */}
              <div className="rounded-xl border border-zinc-800 bg-[#0B0D10] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-zinc-100">
                      TIES-Merging Preset Manager
                    </h3>
                    <p className="text-[11px] text-zinc-400">
                      {activePreset
                        ? activePreset.description
                        : 'Custom alpha & density weights configuration.'}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                    Trimmed: {tiesStats.trimmedParamPercent}% · Consensus:{' '}
                    {tiesStats.estimatedConsensusPercent}%
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="modal-ties-preset" className="sr-only">
                    Select TIES-Merging Preset
                  </label>
                  <select
                    id="modal-ties-preset"
                    value={activeTiesPresetId}
                    onChange={(e) => selectTiesPreset(e.target.value)}
                    className="min-w-[200px] flex-1 rounded-lg border border-zinc-800 bg-[#12161B] px-3 py-2 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
                  >
                    {tiesPresets.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.name}
                        {preset.builtIn ? '' : ' (Custom)'}
                      </option>
                    ))}
                  </select>

                  {activePreset && !activePreset.builtIn && (
                    <button
                      type="button"
                      onClick={() => deleteCustomTiesPreset(activePreset.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-900/70 bg-red-950/30 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-950/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete Preset
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800/80 pt-3">
                  <label htmlFor="new-ties-preset-name" className="sr-only">
                    New custom preset name
                  </label>
                  <input
                    id="new-ties-preset-name"
                    type="text"
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    placeholder="Save current alphas & density as preset..."
                    maxLength={48}
                    className="min-w-[180px] flex-1 rounded-lg border border-zinc-800 bg-[#12161B] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!newPresetName.trim()}
                    onClick={handleSavePreset}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-300 disabled:opacity-40 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Save Preset
                  </button>
                </div>
              </div>

              {/* Alpha Weights & Density Controls */}
              <div className="rounded-xl border border-zinc-800 bg-[#0B0D10] p-4 space-y-4">
                <div>
                  <label
                    htmlFor="modal-ties-density"
                    className="mb-1 flex items-center justify-between text-xs text-zinc-300"
                  >
                    <span>TIES Retention Density Threshold</span>
                    <span className="font-mono text-emerald-400 tabular-nums">
                      {tiesDensity.toFixed(2)}
                    </span>
                  </label>
                  <input
                    id="modal-ties-density"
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

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {OMNI_EXPERT_SPECS.map((expert, idx) => (
                    <div
                      key={expert.id}
                      className="rounded-lg border border-zinc-800/80 bg-[#12161B] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <label
                          htmlFor={`modal-alpha-${expert.id}`}
                          className="font-mono font-medium text-zinc-200"
                        >
                          α {expert.label}
                        </label>
                        <input
                          id={`modal-alpha-${expert.id}`}
                          type="number"
                          min={0}
                          max={2}
                          step={0.05}
                          value={tiesAlphas[idx]}
                          onChange={(e) =>
                            handleUpdateAlpha(
                              idx as 0 | 1 | 2 | 3,
                              Number(e.target.value) || 0
                            )
                          }
                          className="w-20 rounded border border-zinc-700 bg-[#0B0D10] px-2 py-1 text-right font-mono text-xs text-zinc-100 tabular-nums focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                      <input
                        aria-label={`${expert.label} merge alpha slider`}
                        type="range"
                        min={0}
                        max={2}
                        step={0.05}
                        value={tiesAlphas[idx]}
                        onChange={(e) =>
                          handleUpdateAlpha(
                            idx as 0 | 1 | 2 | 3,
                            Number(e.target.value)
                          )
                        }
                        className="w-full accent-emerald-500"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* SafeTensors Export */}
              <div className="rounded-xl border border-zinc-800 bg-[#0B0D10] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-semibold text-zinc-100">
                      Browser Session SafeTensors Export
                    </h3>
                    <p className="text-[11px] text-zinc-400">
                      Consolidates adapter &amp; router weights into a downloadable{' '}
                      <code className="font-mono text-zinc-200">.safetensors</code> checkpoint.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => void handleExportWeights()}
                    className="rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 whitespace-nowrap"
                  >
                    {isExporting ? 'Exporting Weights...' : 'Export .safetensors Weights'}
                  </button>
                </div>

                {exportError && (
                  <p role="alert" className="text-xs text-red-400">
                    {exportError}
                  </p>
                )}

                {lastSafeTensorsExport && (
                  <div
                    role="status"
                    className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 pt-3 font-mono text-xs text-zinc-300 tabular-nums"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-emerald-400">
                        {lastSafeTensorsExport.filename} · {lastSafeTensorsExport.tensorCount}{' '}
                        tensors · {lastSafeTensorsExport.sizeBytes.toLocaleString()} B
                      </div>
                      <div className="truncate text-[11px] text-zinc-500">
                        SHA-256: {lastSafeTensorsExport.sha256}
                      </div>
                    </div>

                    <a
                      href={lastSafeTensorsExport.downloadUrl}
                      download={lastSafeTensorsExport.filename}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-end border-t border-zinc-800/90 px-6 py-3.5">
          <button
            type="button"
            onClick={() => setEngineSettingsOpen(false)}
            className="rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

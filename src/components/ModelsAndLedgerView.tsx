import { VIDEO_MODELS, type VideoModelId } from '../lib/studioLogic';
import { useStudioStore } from '../stores/useStudioStore';
import { OmniVideoGenPanel } from './OmniVideoGenPanel';

const CREDIT_PACKS = [
  {
    id: 'starter_500',
    name: 'Starter Studio Pack',
    audience: 'For solo creators and rapid storyboarding',
    credits: 500,
    price: '$19',
  },
  {
    id: 'pro_2500',
    name: 'Pro Director Pack',
    audience: 'For commercial cuts and multi-scene spots',
    credits: 2500,
    price: '$79',
  },
  {
    id: 'enterprise_10000',
    name: 'Enterprise Production Pack',
    audience: 'For studio pipelines and high-volume renders',
    credits: 10000,
    price: '$249',
  },
];

export function ModelsView() {
  const { engineSettings, setEngineSettingsOpen, setArchitectureModalOpen } =
    useStudioStore();
  const modeLabel =
    engineSettings.mode === 'hf_gradio_space'
      ? 'HF Gradio Space (ZeroGPU)'
      : engineSettings.mode === 'colab_tunnel'
        ? 'Google Colab / Tunnel'
        : 'Local Simulator';

  return (
    <main className="mx-auto w-full min-w-0 max-w-6xl px-4 py-6 sm:px-6 sm:py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <h1 className="font-display text-2xl font-bold text-zinc-100">
            OmniEngine Native Inference Fleet
          </h1>
          <p className="max-w-2xl text-sm text-zinc-400">
            Each storyboard scene is compiled directly into a typed OmniEngine Diffusers
            payload with VRAM CPU offloading, Hugging Face Gradio ZeroGPU, and Google Colab
            T4 tunnel adapters—zero node-graph overhead.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setArchitectureModalOpen(true)}
            className="rounded-lg border border-zinc-700 bg-[#12161B] px-3.5 py-2 font-mono text-xs font-medium text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-300 whitespace-nowrap"
          >
            Inspect PyTorch Graph
          </button>
          <button
            type="button"
            onClick={() => setEngineSettingsOpen(true, 'compute')}
            className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 font-mono text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
          >
            Compute: {modeLabel} · Configure
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {(Object.keys(VIDEO_MODELS) as VideoModelId[]).map((key) => {
          const model = VIDEO_MODELS[key];
          return (
            <section
              key={model.id}
              className="flex min-w-0 flex-col justify-between rounded-xl border border-zinc-800 bg-[#12161B] p-5 space-y-5"
            >
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold text-zinc-100">
                    {model.name}
                  </h2>
                  <span className="font-mono text-xs font-medium text-emerald-400 tabular-nums shrink-0">
                    {model.creditsPerSecond} cr/sec
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-zinc-400">
                  {model.tagline}
                </p>
              </div>

              <dl className="space-y-2 border-t border-zinc-800/80 pt-4 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0 text-zinc-500">Diffusers Pipeline</dt>
                  <dd className="min-w-0 truncate font-mono text-zinc-200">{model.hfRepo}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Native Audio / SFX</dt>
                  <dd className="font-mono text-zinc-200">
                    {model.supportsNativeAudio ? 'Synchronized AV' : 'Video Only'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Max Scene Duration</dt>
                  <dd className="font-mono text-zinc-200 tabular-nums">
                    {model.maxDurationSec}s
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Precision</dt>
                  <dd className="font-mono text-zinc-200">{model.precision}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">16:9 Output</dt>
                  <dd className="font-mono text-zinc-200 tabular-nums">
                    {model.resolutions['16:9'].width}×{model.resolutions['16:9'].height}
                  </dd>
                </div>
              </dl>
            </section>
          );
        })}
      </div>

      <OmniVideoGenPanel />
    </main>
  );
}

export function LedgerView() {
  const { wallet, topUp, setRoute } = useStudioStore();

  return (
    <main className="mx-auto w-full min-w-0 max-w-6xl px-4 py-6 sm:px-6 sm:py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="font-display text-2xl font-bold text-zinc-100">
            Atomic Credit Ledger
          </h1>
          <p className="text-sm text-zinc-400">
            Immutable hold, commit, and automatic refund history protecting every
            GPU dispatch.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setRoute('studio')}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-800 whitespace-nowrap shrink-0"
        >
          Back to Studio
        </button>
      </div>

      {/* Wallet Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-800 bg-[#12161B] p-5">
          <div className="text-xs text-zinc-400">Available Balance</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-zinc-100 tabular-nums">
            {wallet.creditBalance} cr
          </div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-[#12161B] p-5">
          <div className="text-xs text-zinc-400">Currently Held (In-Flight)</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-amber-400 tabular-nums">
            {wallet.heldCredits} cr
          </div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-[#12161B] p-5">
          <div className="text-xs text-zinc-400">Lifetime Committed</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
            {wallet.committedCredits} cr
          </div>
        </div>
      </div>

      {/* Credit Top-Up Packs */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-zinc-100">
          Add Studio Credits
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {CREDIT_PACKS.map((pack) => (
            <div
              key={pack.id}
              className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-[#12161B] p-5 space-y-4"
            >
              <div>
                <div className="flex items-baseline justify-between">
                  <h3 className="text-sm font-semibold text-zinc-100">
                    {pack.name}
                  </h3>
                  <span className="font-mono text-sm font-semibold text-emerald-400 tabular-nums">
                    {pack.price}
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-400">{pack.audience}</p>
              </div>
              <button
                type="button"
                onClick={() => topUp(pack.credits, pack.name)}
                className="w-full rounded-lg bg-zinc-800 px-3.5 py-2 font-mono text-xs font-semibold text-zinc-100 transition-colors hover:bg-emerald-500 hover:text-zinc-950"
              >
                Add +{pack.credits} Credits
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Ledger Table */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-zinc-100">
          Transaction Audit Log
        </h2>
        <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-[#12161B]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400">
                <th className="px-4 py-3 font-medium">Entry Type</th>
                <th className="px-4 py-3 font-medium">Description</th>
                <th className="px-4 py-3 text-right font-medium">Balance Delta</th>
                <th className="px-4 py-3 text-right font-medium">Held Delta</th>
                <th className="px-4 py-3 text-right font-medium">Balance After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {wallet.ledger.map((entry) => (
                <tr key={entry.id} className="hover:bg-zinc-900/60">
                  <td className="px-4 py-3 font-mono text-zinc-200 whitespace-nowrap">
                    {entry.entryType}
                  </td>
                  <td className="px-4 py-3 text-zinc-300">{entry.description}</td>
                  <td
                    className={`px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap ${
                      entry.amount > 0
                        ? 'text-emerald-400'
                        : entry.amount < 0
                          ? 'text-amber-300'
                          : 'text-zinc-500'
                    }`}
                  >
                    {entry.amount > 0 ? `+${entry.amount}` : entry.amount}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-400 tabular-nums whitespace-nowrap">
                    {entry.heldDelta > 0 ? `+${entry.heldDelta}` : entry.heldDelta}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-100 tabular-nums whitespace-nowrap">
                    {entry.balanceAfter}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

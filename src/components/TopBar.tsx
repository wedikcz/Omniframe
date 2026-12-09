import { Cpu, Layers } from 'lucide-react';
import { useStudioStore, type AppRoute } from '../stores/useStudioStore';

export function TopBar() {
  const {
    route,
    setRoute,
    wallet,
    engineSettings,
    setEngineSettingsOpen,
    setArchitectureModalOpen,
  } = useStudioStore();

  const navItems: Array<{ id: AppRoute; label: string }> = [
    { id: 'studio', label: 'Studio' },
    { id: 'models', label: 'Models' },
    { id: 'ledger', label: 'Ledger' },
  ];

  const isRemote = engineSettings.mode !== 'local_sim';

  return (
    <header className="flex h-14 items-center justify-between gap-2 sm:gap-6 md:gap-8 border-b border-zinc-800/90 bg-[#0B0D10] px-3 sm:px-5">
      <a
        href="#studio"
        onClick={(e) => {
          e.preventDefault();
          setRoute('studio');
        }}
        className="font-display text-sm sm:text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0"
      >
        OmniFrame AI
      </a>

      <nav aria-label="Primary navigation" className="flex items-center gap-3 sm:gap-6">
        {navItems.map((item) => {
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setRoute(item.id)}
              className={`text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-sm py-1 ${
                active
                  ? 'text-zinc-100 border-b border-emerald-500'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        <button
          type="button"
          aria-label="Open PyTorch Architecture Modal"
          title="OmniVideoGenModel Architecture & Tensor Inspector"
          onClick={() => setArchitectureModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#12161B] px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium text-zinc-300 hover:border-emerald-500/50 hover:text-emerald-300 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <Layers className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          <span className="hidden md:inline">Model Graph</span>
        </button>

        <button
          type="button"
          aria-label="Engine Settings"
          onClick={() => setEngineSettingsOpen(true, 'compute')}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
            isRemote
              ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
              : 'border-zinc-800 bg-[#12161B] text-zinc-300 hover:border-zinc-700 hover:text-zinc-100'
          }`}
        >
          <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Engine Settings</span>
        </button>

        <button
          type="button"
          onClick={() => setRoute('ledger')}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 sm:px-3.5 py-1.5 font-mono text-[11px] sm:text-xs font-medium text-zinc-100 tabular-nums whitespace-nowrap shrink-0 transition-colors hover:border-emerald-500/60 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          {wallet.creditBalance} cr
          {wallet.heldCredits > 0 ? ` (${wallet.heldCredits})` : ''}
        </button>
      </div>
    </header>
  );
}

import { useSuperStudioStore } from '../../stores/useSuperStudioStore.ts';
import type { StudioMode } from '../../lib/studioTypes.ts';

const NAV_ITEMS: Array<{ id: StudioMode; label: string }> = [
  { id: 'cinema', label: 'Kino' },
  { id: 'dreamina', label: 'Dreamina Studio' },
  { id: 'canvas', label: 'Plátno' },
  { id: 'audio', label: 'Zvuk' },
  { id: 'lora', label: 'LoRA Lab' },
  { id: 'graph', label: 'Uzly' },
  { id: 'tools', label: 'AI Nástroje & OSINT' },
  { id: 'api', label: 'API & Automatizace' },
];

export function StudioHeader() {
  const mode = useSuperStudioStore((s) => s.mode);
  const setMode = useSuperStudioStore((s) => s.setMode);
  const authUser = useSuperStudioStore((s) => s.authUser);
  const signIn = useSuperStudioStore((s) => s.signIn);
  const signOutUser = useSuperStudioStore((s) => s.signOutUser);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-zinc-800/80 bg-[#0E1015] px-5">
      <button
        type="button"
        onClick={() => setMode('cinema')}
        className="font-display whitespace-nowrap shrink-0 text-lg font-semibold tracking-tight text-zinc-100 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
      >
        OmniFrame
      </button>

      <nav
        aria-label="Režimy studia"
        className="flex min-w-0 items-center gap-6 overflow-x-auto text-sm font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={`relative whitespace-nowrap shrink-0 py-4 transition-colors focus-visible:outline-none ${
                active ? 'text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {item.label}
              {active && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-amber-500" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="shrink-0">
        {authUser ? (
          <button
            type="button"
            onClick={() => void signOutUser()}
            title={`Přihlášen účet ${authUser.email}. Kliknutím se odhlásíte.`}
            className="whitespace-nowrap shrink-0 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white"
          >
            Odhlásit se
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void signIn()}
            className="whitespace-nowrap shrink-0 rounded-md bg-amber-500 px-4 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
          >
            Přihlásit se
          </button>
        )}
      </div>
    </header>
  );
}

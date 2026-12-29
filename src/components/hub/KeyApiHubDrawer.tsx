import { X } from 'lucide-react';
import { useSuperStudioStore } from '../../stores/useSuperStudioStore.ts';
import { ApiAutomationPanel } from '../api/ApiAutomationPanel.tsx';

export function KeyApiHubDrawer() {
  const open = useSuperStudioStore((s) => s.keyHubOpen);
  const keyHubTab = useSuperStudioStore((s) => s.keyHubTab);
  const setOpen = useSuperStudioStore((s) => s.setKeyHubOpen);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-label="Osobní klíč a hybridní API Hub"
        className="flex h-full w-full max-w-4xl flex-col border-l border-zinc-800 bg-[#101318]"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-zinc-100">
              Osobní klíč & Hybridní API Hub
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Master Key · vlastní /v1/custom/* endpointy · pipeline · OpenAPI / FastAPI · SSE eventy · návody
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Zavřít panel"
            className="rounded-md p-2 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ApiAutomationPanel variant="drawer" initialTab={keyHubTab} />
      </div>
    </div>
  );
}

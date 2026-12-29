import { ApiAutomationPanel } from './ApiAutomationPanel.tsx';

export function ApiAutomationStudio() {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#0B0D10]">
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-4 border-b border-zinc-800/80 bg-[#0E1015] px-6 py-4">
        <div>
          <h1 className="font-display text-xl font-semibold tracking-tight text-zinc-100">
            API & Automatizace
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            Vlastní /v1/custom/* endpointy · kompletní OpenAPI 3.1 & FastAPI · řetězení pipeline jedním voláním · živé SSE eventy
          </p>
        </div>
      </div>
      <ApiAutomationPanel variant="page" initialTab="custom" />
    </div>
  );
}

import { TopBar } from './components/TopBar';
import { DirectorChat } from './components/DirectorChat';
import { ExecutionWorkspace } from './components/ExecutionWorkspace';
import { LedgerView, ModelsView } from './components/ModelsAndLedgerView';
import { EngineSettingsModal } from './components/EngineSettingsModal';
import { ArchitectureModal } from './components/ArchitectureModal';
import { useStudioStore } from './stores/useStudioStore';

export default function App() {
  const route = useStudioStore((s) => s.route);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#0B0D10] text-zinc-100 flex flex-col">
      <TopBar />
      <EngineSettingsModal />
      <ArchitectureModal />

      {route === 'studio' && (
        <main className="grid flex-1 grid-cols-1 lg:flex-none lg:h-[calc(100vh-3.5rem)] lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
          <section
            aria-label="Conversational AI Director"
            className="flex min-h-[460px] min-w-0 flex-col border-b border-zinc-800/90 lg:col-span-4 lg:h-full lg:min-h-0 lg:overflow-hidden lg:border-b-0 lg:border-r"
          >
            <DirectorChat />
          </section>
          <section
            aria-label="Live Execution Workspace"
            className="flex min-h-[540px] min-w-0 flex-col lg:col-span-8 lg:h-full lg:min-h-0 lg:overflow-hidden"
          >
            <ExecutionWorkspace />
          </section>
        </main>
      )}

      {route === 'models' && <ModelsView />}
      {route === 'ledger' && <LedgerView />}
    </div>
  );
}

import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Code2, Download, KeyRound, Shield } from 'lucide-react';
import { MODELS_REGISTRY } from '../../config/models.registry.ts';
import { useSuperStudioStore } from '../../stores/useSuperStudioStore.ts';

export function StudioBeginnerFooter() {
  const [expanded, setExpanded] = useState(false);
  const setKeyHubOpen = useSuperStudioStore((s) => s.setKeyHubOpen);
  const setMode = useSuperStudioStore((s) => s.setMode);
  const activeModelId = useSuperStudioStore((s) => s.activeModelId);
  const aspectRatio = useSuperStudioStore((s) => s.aspectRatio);
  const cameraConfig = useSuperStudioStore((s) => s.cameraConfig);
  const batchCount = useSuperStudioStore((s) => s.batchCount);
  const batchSeedMode = useSuperStudioStore((s) => s.batchSeedMode);
  const batchSeedStep = useSuperStudioStore((s) => s.batchSeedStep);
  const customEndpoints = useSuperStudioStore((s) => s.customEndpoints);

  const handleExportStudioConfig = () => {
    // Bezpečný export bez citlivých klíčů a tokenů
    const configSnapshot = {
      app: 'OmniFrame AI Super-Studio (Free / Open-Weight)',
      version: '2.5.0',
      exportedAt: new Date().toISOString(),
      unlimitedFreeMode: true,
      activeModelId,
      aspectRatio,
      cameraConfig,
      batchSettings: {
        count: batchCount,
        seedMode: batchSeedMode,
        seedStep: batchSeedStep,
      },
      customEndpointsCount: customEndpoints.length,
      customEndpointsSlugs: customEndpoints.map((e) => ({
        slug: e.slug,
        name: e.name,
        targetType: e.targetType,
        modelId: e.modelId,
      })),
      openWeightModelsCount: MODELS_REGISTRY.length,
      openWeightModelIds: MODELS_REGISTRY.map((m) => m.id),
      freeTierEndpoints: [
        '/openapi.json',
        '/v1/export/fastapi.py',
        '/v1/osint/dns',
        '/v1/osint/tls',
        '/v1/osint/headers',
        '/v1/osint/rdap',
        '/v1/osint/hf-models',
        '/v1/tools/recommend',
      ],
    };
    const blob = new Blob([JSON.stringify(configSnapshot, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'omniframe-studio-config.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <footer className="shrink-0 border-t border-zinc-800/80 bg-[#0E1015] text-xs text-zinc-400">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1.5 text-zinc-300 transition-colors hover:text-amber-300"
        >
          <BookOpen className="h-3.5 w-3.5 text-amber-400" />
          <span className="font-medium">Rychlý průvodce (všech 8 sekcí) & návody</span>
          {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>

        <div className="flex flex-wrap items-center gap-4 text-[11px]">
          <button
            type="button"
            onClick={handleExportStudioConfig}
            className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300"
          >
            <Download className="h-3 w-3" />
            Export nastavení (JSON)
          </button>
          <button
            type="button"
            onClick={() => setKeyHubOpen(true, 'guides')}
            className="hover:text-amber-300"
          >
            Kompletní návody
          </button>
          <button
            type="button"
            onClick={() => setMode('tools')}
            className="inline-flex items-center gap-1 hover:text-amber-300"
          >
            <Shield className="h-3 w-3" />
            AI & OSINT
          </button>
          <button
            type="button"
            onClick={() => setKeyHubOpen(true, 'keys')}
            className="inline-flex items-center gap-1 hover:text-amber-300"
          >
            <KeyRound className="h-3 w-3" />
            Osobní klíč
          </button>
          <button
            type="button"
            onClick={() => setMode('api')}
            className="inline-flex items-center gap-1 hover:text-amber-300"
          >
            <Code2 className="h-3 w-3" />
            API & Automatizace
          </button>
          <a
            href="/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="hover:text-amber-300"
          >
            OpenAPI 3.1
          </a>
        </div>
      </div>

      {expanded && (
        <div className="grid gap-4 border-t border-zinc-800/70 bg-[#0B0D10] px-5 py-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <div className="font-semibold text-zinc-100">1. Kino & Seedance 2.5 PRO</div>
            <p className="text-[11px] leading-relaxed text-zinc-400">
              Start/End snímky, reference postavy, nativní Audio Sync, dávkové generování 1–8 variant (offsety +1/+10/+100) a synchronní porovnávač se <strong>Zpět (Undo)</strong>.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-zinc-100">2. Dreamina Studio (CapCut klon)</div>
            <p className="text-[11px] leading-relaxed text-zinc-400">
              Více-stopá časová osa, <strong>Střih na beat (BPM)</strong>, Text-to-Template, AI titulky, Lip-Sync Avatar, Motion Brush a export bez vodoznaku pro TikTok, Reels i Shorts.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-zinc-100">3. AI Nástroje, OSINT & Open-Weight</div>
            <p className="text-[11px] leading-relaxed text-zinc-400">
              Reálný DNS/TLS/HTTP/RDAP audit, prohlížečový EXIF čistič, živý HuggingFace vyhledávač, Whisper, DeepSeek-R1, Qwen-Coder, Kokoro, RMBG-2.0, 3D i vlastní nástroje v DB.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-zinc-100">4. Master Key & Free-Tier nasazení</div>
            <p className="text-[11px] leading-relaxed text-zinc-400">
              Po přihlášení Google si v <strong>Klíč & API Hub</strong> vygenerujete vlastní klíč <code className="font-mono text-zinc-300">of_master_*</code>. V záložce <strong>Návody</strong> najdete Docker profily i návod na nasazení zdarma.
            </p>
          </div>
        </div>
      )}
    </footer>
  );
}

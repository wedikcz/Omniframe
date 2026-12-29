import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  BookOpen,
  Check,
  Code2,
  Copy,
  Download,
  KeyRound,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  Workflow,
} from 'lucide-react';
import { MODELS_REGISTRY, type AspectRatio } from '../../config/models.registry.ts';
import { authFetch } from '../../lib/firebase.ts';
import { useSuperStudioStore, type HybridEventItem } from '../../stores/useSuperStudioStore.ts';
import type {
  CustomEndpointDTO,
  CustomEndpointTargetType,
  PipelineStepConfig,
  PipelineStepKind,
} from '../../lib/studioTypes.ts';

export type ApiHubTab = 'keys' | 'custom' | 'pipeline' | 'specs' | 'events' | 'guides';

type BuiltinEndpointId =
  | 'models'
  | 'chat'
  | 'images'
  | 'videos'
  | 'speech'
  | 'workflow'
  | 'pipeline'
  | 'events';

type LangId = 'curl' | 'ts' | 'py' | 'openai';

const TABS: Array<{ id: ApiHubTab; label: string }> = [
  { id: 'keys', label: 'Klíč & Brána' },
  { id: 'custom', label: 'Custom Endpointy' },
  { id: 'pipeline', label: 'Pipeline řetězení' },
  { id: 'specs', label: 'OpenAPI / FastAPI' },
  { id: 'events', label: 'Živé Eventy' },
  { id: 'guides', label: 'Návody' },
];

const BUILTIN_ENDPOINTS: Array<{
  id: BuiltinEndpointId;
  method: 'GET' | 'POST';
  path: string;
  title: string;
  description: string;
}> = [
  { id: 'models', method: 'GET', path: '/v1/models', title: 'Katalog modelů', description: 'Seznam všech modelů kompatibilní s OpenAI SDK.' },
  { id: 'chat', method: 'POST', path: '/v1/chat/completions', title: 'LLM / Prompt Enhancer', description: 'OpenAI-compatible endpoint přes LM Studio nebo vestavěný optimalizátor.' },
  { id: 'images', method: 'POST', path: '/v1/images/generations', title: 'Obrázky', description: 'FLUX.1, SDXL a Inpaint přes jednotný endpoint.' },
  { id: 'videos', method: 'POST', path: '/v1/videos/generations', title: 'Video', description: 'Seedance 2.5 PRO, Wan 2.2 a kamera vektory.' },
  { id: 'speech', method: 'POST', path: '/v1/audio/speech', title: 'Hlas & Lip-Sync', description: 'F5-TTS, Fish Speech, MMAudio a LatentSync.' },
  { id: 'workflow', method: 'POST', path: '/v1/workflows/run', title: 'ComfyUI Graph', description: 'Přímé spuštění vlastního JSON grafu.' },
  { id: 'pipeline', method: 'POST', path: '/v1/pipelines/run', title: 'Celá Pipeline', description: 'Řetězení text → obrázek → video → zvuk jedním voláním.' },
  { id: 'events', method: 'GET', path: '/v1/events/stream', title: 'SSE Stream', description: 'Živý proud všech serverových eventů a volání.' },
];

const TARGET_TYPE_LABELS: Record<CustomEndpointTargetType, string> = {
  prompt: 'Text / Prompt Enhancer',
  image: 'Generování obrázku',
  video: 'Generování videa',
  audio: 'Hlas / SFX / Lip-Sync',
  workflow: 'ComfyUI Workflow',
  pipeline: 'Celá řetězená pipeline',
};

const STEP_KIND_LABELS: Record<PipelineStepKind, string> = {
  text: '1. Text & Prompt (LLM)',
  image: '2. Obrázek (T2I)',
  video: '3. Video (T2V / I2V)',
  audio: '4. Zvuk & Hlas (TTS)',
  upscale: '5. Upscale 4K',
};

const STEP_MODEL_OPTIONS: Record<PipelineStepKind, Array<{ id: string; label: string }>> = {
  text: MODELS_REGISTRY.filter((m) => m.category === 'llm').map((m) => ({ id: m.id, label: m.name })),
  image: MODELS_REGISTRY.filter((m) => ['t2i', 'inpaint'].includes(m.category)).map((m) => ({ id: m.id, label: m.name })),
  video: MODELS_REGISTRY.filter((m) => ['t2v', 'i2v', 'v2v'].includes(m.category)).map((m) => ({ id: m.id, label: m.name })),
  audio: MODELS_REGISTRY.filter((m) => ['tts', 'sfx', 'lipsync'].includes(m.category)).map((m) => ({ id: m.id, label: m.name })),
  upscale: MODELS_REGISTRY.filter((m) => m.category === 'upscale').map((m) => ({ id: m.id, label: m.name })),
};

const INITIAL_PIPELINE_STATE: Array<PipelineStepConfig & { enabled: boolean }> = [
  { kind: 'text', modelId: STEP_MODEL_OPTIONS.text[0]?.id || 'lmstudio-llama3', enabled: true },
  { kind: 'image', modelId: STEP_MODEL_OPTIONS.image[0]?.id || 'flux-1-dev', enabled: true },
  { kind: 'video', modelId: STEP_MODEL_OPTIONS.video[0]?.id || 'own-seedance-2.5-pro', enabled: true },
  { kind: 'audio', modelId: STEP_MODEL_OPTIONS.audio[0]?.id || 'f5-tts', enabled: true },
  { kind: 'upscale', modelId: STEP_MODEL_OPTIONS.upscale[0]?.id || 'supir-upscale', enabled: false },
];

export function ApiAutomationPanel({
  variant,
  initialTab = 'keys',
}: {
  variant: 'drawer' | 'page';
  initialTab?: ApiHubTab;
}) {
  const authUser = useSuperStudioStore((s) => s.authUser);
  const signIn = useSuperStudioStore((s) => s.signIn);
  const studioKey = useSuperStudioStore((s) => s.studioKey);
  const revealedRawKey = useSuperStudioStore((s) => s.revealedRawKey);
  const rotateStudioKey = useSuperStudioStore((s) => s.rotateStudioKey);
  const saveWebhookUrl = useSuperStudioStore((s) => s.saveWebhookUrl);
  const sendTestHybridEvent = useSuperStudioStore((s) => s.sendTestHybridEvent);
  const replayHybridEvent = useSuperStudioStore((s) => s.replayHybridEvent);
  const hybridEvents = useSuperStudioStore((s) => s.hybridEvents);
  const customEndpoints = useSuperStudioStore((s) => s.customEndpoints);
  const createCustomEndpoint = useSuperStudioStore((s) => s.createCustomEndpoint);
  const toggleCustomEndpoint = useSuperStudioStore((s) => s.toggleCustomEndpoint);
  const deleteCustomEndpoint = useSuperStudioStore((s) => s.deleteCustomEndpoint);
  const testCustomEndpoint = useSuperStudioStore((s) => s.testCustomEndpoint);
  const pipelineRuns = useSuperStudioStore((s) => s.pipelineRuns);
  const runningPipeline = useSuperStudioStore((s) => s.runningPipeline);
  const runChainedPipeline = useSuperStudioStore((s) => s.runChainedPipeline);

  const [activeTab, setActiveTab] = useState<ApiHubTab>(initialTab);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Tab 1: Keys & Gateway state
  const [selectedEndpoint, setSelectedEndpoint] = useState<BuiltinEndpointId>('pipeline');
  const [selectedLang, setSelectedLang] = useState<LangId>('curl');
  const [webhookInput, setWebhookInput] = useState('');

  // Tab 2: Custom Endpoint Builder state
  const [epName, setEpName] = useState('');
  const [epSlug, setEpSlug] = useState('');
  const [epDesc, setEpDesc] = useState('');
  const [epType, setEpType] = useState<CustomEndpointTargetType>('video');
  const [epModelId, setEpModelId] = useState('own-seedance-2.5-pro');
  const [epTemplate, setEpTemplate] = useState('Filmová scéna: {{input}}, 35mm anamorfický objektiv');
  const [epAspect, setEpAspect] = useState<AspectRatio>('16:9');
  const [creatingEp, setCreatingEp] = useState(false);

  const [testingEpId, setTestingEpId] = useState<string | null>(null);
  const [testInput, setTestInput] = useState('Noční Praha v dešti, teplé odrazy lamp na dlažbě');
  const [testResult, setTestResult] = useState<{
    endpoint: string;
    status: number;
    latencyMs: number;
    renderedPrompt: string;
    response: Record<string, unknown>;
  } | null>(null);

  // Tab 3: Pipeline Composer state
  const [pipeName, setPipeName] = useState('Produkční řetězec');
  const [pipePrompt, setPipePrompt] = useState(
    'Architektonické atrium s ranním světlem, pomalý průlet kamery a teplý hlasový doprovod.'
  );
  const [pipeAspect, setPipeAspect] = useState<AspectRatio>('16:9');
  const [pipeSteps, setPipeSteps] = useState(INITIAL_PIPELINE_STATE);
  const [lastPipelineResult, setLastPipelineResult] = useState<{
    finalPrompt: string;
    outputs: Record<string, string | null | undefined>;
  } | null>(null);

  // Tab 4: OpenAPI / FastAPI state
  const [specMode, setSpecMode] = useState<'openapi' | 'fastapi'>('openapi');
  const [specContent, setSpecContent] = useState('');
  const [loadingSpec, setLoadingSpec] = useState(false);

  // Tab 5: Event filter state
  const [eventSourceFilter, setEventSourceFilter] = useState<string>('all');
  const [eventSearch, setEventSearch] = useState('');

  const baseUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://vase-studio.app';
  const displayToken = revealedRawKey || studioKey?.keyHint || 'of_master_VAS_KLIC';

  const activeEp = BUILTIN_ENDPOINTS.find((e) => e.id === selectedEndpoint) || BUILTIN_ENDPOINTS[0];

  const activeStepsPayload = useMemo<PipelineStepConfig[]>(
    () => pipeSteps.filter((s) => s.enabled).map(({ kind, modelId }) => ({ kind, modelId })),
    [pipeSteps]
  );

  const generatedSnippet = useMemo(() => {
    const sampleBody: Record<BuiltinEndpointId, Record<string, unknown> | null> = {
      models: null,
      chat: {
        model: 'lmstudio-llama3',
        messages: [{ role: 'user', content: 'Noční jízda v dešti po Praze, 35mm objektiv' }],
      },
      images: {
        model: 'flux-1-dev',
        prompt: 'Titanové hodinky na tmavé břidlici, studiové nasvícení',
        aspect_ratio: '4:3',
      },
      videos: {
        model: 'own-seedance-2.5-pro',
        prompt: 'Pobřežní silnice za soumraku, jemná mořská mlha',
        aspect_ratio: '16:9',
        camera_config: { preset: 'dolly_zoom', intensity: 75, pan: 0, tilt: 0, zoom: 7, roll: 0, speed: 1.0 },
      },
      speech: {
        model: 'f5-tts',
        input: 'Vítejte v jednotném osobním AI studiu bez limitů.',
        emotion: 'warm',
        speed: 1.0,
      },
      workflow: {
        modelId: 'flux-1-dev',
        prompt: 'Architektonické atrium s denním světlem',
        workflow: { '1': { class_type: 'CheckpointLoaderSimple', inputs: {} } },
      },
      pipeline: {
        name: pipeName,
        prompt: pipePrompt,
        aspect_ratio: pipeAspect,
        steps: activeStepsPayload,
      },
      events: null,
    };
    const bodyObj = sampleBody[selectedEndpoint];
    const bodyJson = bodyObj ? JSON.stringify(bodyObj, null, 2) : '';

    if (selectedLang === 'curl') {
      if (activeEp.id === 'events') {
        return `curl -N "${baseUrl}${activeEp.path}" \\\n  -H "Authorization: Bearer ${displayToken}"`;
      }
      if (!bodyObj) {
        return `curl "${baseUrl}${activeEp.path}" \\\n  -H "Authorization: Bearer ${displayToken}"`;
      }
      return `curl -X POST "${baseUrl}${activeEp.path}" \\\n  -H "Authorization: Bearer ${displayToken}" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(bodyObj)}'`;
    }

    if (selectedLang === 'ts') {
      if (activeEp.id === 'events') {
        return `const sse = new EventSource("${baseUrl}${activeEp.path}");\nsse.onmessage = (e) => console.log(JSON.parse(e.data));`;
      }
      return `const res = await fetch("${baseUrl}${activeEp.path}", {\n  method: "${activeEp.method}",\n  headers: {\n    "Authorization": "Bearer ${displayToken}",\n    "Content-Type": "application/json",\n  },${bodyObj ? `\n  body: JSON.stringify(${bodyJson}),` : ''}\n});\nconst data = await res.json();`;
    }

    if (selectedLang === 'py') {
      return `import requests\n\nres = requests.${activeEp.method.toLowerCase()}(\n    "${baseUrl}${activeEp.path}",\n    headers={"Authorization": "Bearer ${displayToken}"},${bodyObj ? `\n    json=${bodyJson.replace(/true/g, 'True').replace(/false/g, 'False')},` : ''}\n)\nprint(res.json())`;
    }

    return `import OpenAI from "openai";\n\nconst client = new OpenAI({\n  baseURL: "${baseUrl}/v1",\n  apiKey: "${displayToken}",\n});\n\nconst reply = await client.chat.completions.create({\n  model: "lmstudio-llama3",\n  messages: [{ role: "user", content: "Vylepši scénu v dešti" }],\n});`;
  }, [activeEp, activeStepsPayload, baseUrl, displayToken, pipeAspect, pipeName, pipePrompt, selectedEndpoint, selectedLang]);

  useEffect(() => {
    if (activeTab !== 'specs') return;
    let cancelled = false;
    setLoadingSpec(true);
    const url = specMode === 'openapi' ? '/openapi.json' : '/v1/export/fastapi.py';
    const loader = authUser ? authFetch(url) : fetch(url);
    void loader
      .then(async (res) => {
        if (!res.ok) throw new Error('Specifikaci se nepodařilo načíst.');
        const text =
          specMode === 'openapi' ? JSON.stringify(await res.json(), null, 2) : await res.text();
        if (!cancelled) setSpecContent(text);
      })
      .catch(() => {
        if (!cancelled) setSpecContent('// Nepodařilo se načíst specifikaci ze serveru.');
      })
      .finally(() => {
        if (!cancelled) setLoadingSpec(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, authUser, customEndpoints.length, specMode]);

  const filteredEvents = useMemo(() => {
    const q = eventSearch.trim().toLowerCase();
    return hybridEvents.filter((ev) => {
      if (eventSourceFilter !== 'all') {
        if (eventSourceFilter === 'pipeline' && !ev.eventType.startsWith('pipeline.')) return false;
        if (eventSourceFilter !== 'pipeline' && ev.source !== eventSourceFilter) return false;
      }
      if (!q) return true;
      return (
        ev.eventType.toLowerCase().includes(q) ||
        ev.endpoint.toLowerCase().includes(q) ||
        ev.payloadSummary.toLowerCase().includes(q)
      );
    });
  }, [eventSearch, eventSourceFilter, hybridEvents]);

  const copyText = (id: string, value: string) => {
    void navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCreateEndpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!epName.trim() || !epSlug.trim()) return;
    setCreatingEp(true);
    const created = await createCustomEndpoint({
      name: epName.trim(),
      slug: epSlug.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-'),
      description: epDesc.trim(),
      targetType: epType,
      modelId: epModelId,
      promptTemplate: epTemplate.trim() || '{{input}}',
      defaultAspectRatio: epAspect,
      pipelineSteps: epType === 'pipeline' ? activeStepsPayload : [],
    });
    setCreatingEp(false);
    if (created) {
      setEpName('');
      setEpSlug('');
      setEpDesc('');
    }
  };

  const handleRunEndpointTest = async (ep: CustomEndpointDTO) => {
    setTestingEpId(ep.id);
    const res = await testCustomEndpoint(ep.id, testInput);
    if (res) {
      setTestResult(res);
    }
    setTestingEpId(null);
  };

  const handleRunPipeline = async () => {
    if (activeStepsPayload.length === 0 || !pipePrompt.trim()) return;
    const res = await runChainedPipeline({
      name: pipeName.trim() || 'Kompletní pipeline',
      prompt: pipePrompt.trim(),
      aspect_ratio: pipeAspect,
      steps: activeStepsPayload,
    });
    if (res) {
      setLastPipelineResult({
        finalPrompt: res.finalPrompt,
        outputs: res.outputs,
      });
    }
  };

  const handleReplay = (ev: HybridEventItem) => {
    void replayHybridEvent(ev);
  };

  const isPage = variant === 'page';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Sub-navigation Tabs */}
      <div
        className={`flex shrink-0 items-center gap-1 overflow-x-auto border-b border-zinc-800 ${
          isPage ? 'bg-[#0E1015] px-5' : 'bg-[#0E1015] px-6'
        }`}
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative whitespace-nowrap shrink-0 px-3.5 py-3 text-xs font-medium transition-colors ${
                active ? 'text-amber-300' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
              {tab.id === 'custom' && customEndpoints.length > 0 && (
                <span className="ml-1.5 font-mono text-[10px] text-zinc-500">
                  {customEndpoints.length}
                </span>
              )}
              {active && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-amber-500" />}
            </button>
          );
        })}
      </div>

      {/* Tab Content Area */}
      <div className={`min-h-0 flex-1 overflow-y-auto ${isPage ? 'p-6' : 'p-6'}`}>
        <div className={`space-y-6 ${isPage ? 'mx-auto max-w-6xl' : ''}`}>
          {/* TAB 1: MASTER KEY & /V1 GATEWAY */}
          {activeTab === 'keys' && (
            <>
              <section className="space-y-3 border border-zinc-800 bg-[#141820] p-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-amber-400" />
                    <h3 className="text-sm font-semibold text-zinc-100">
                      Hlavní osobní klíč (Master Key)
                    </h3>
                  </div>
                  {studioKey && (
                    <span className="font-mono text-xs tabular-nums text-zinc-400">
                      {studioKey.totalCalls} volání
                    </span>
                  )}
                </div>

                {!authUser ? (
                  <div className="flex flex-col items-start justify-between gap-3 pt-1 sm:flex-row sm:items-center">
                    <p className="text-xs leading-relaxed text-zinc-400">
                      Generování osobního Master Key (`of_master_...`) a správa webhooků jsou chráněny přihlášením účtem Google.
                    </p>
                    <button
                      type="button"
                      onClick={() => void signIn()}
                      className="whitespace-nowrap rounded-md bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                    >
                      Přihlásit se
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="min-w-0 flex-1 rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 font-mono text-xs text-zinc-200">
                        <span className="block truncate">
                          {revealedRawKey ||
                            studioKey?.keyHint ||
                            'Zatím nevygenerováno — klikněte na Vygenerovat klíč'}
                        </span>
                      </div>
                      {(revealedRawKey || studioKey?.keyHint) && (
                        <button
                          type="button"
                          onClick={() => copyText('key', revealedRawKey || studioKey?.keyHint || '')}
                          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 hover:border-zinc-500"
                        >
                          {copiedId === 'key' ? <Check className="h-3.5 w-3.5 text-amber-400" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedId === 'key' ? 'Zkopírováno' : 'Kopírovat'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void rotateStudioKey()}
                        className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {studioKey ? 'Rotovat klíč' : 'Vygenerovat klíč'}
                      </button>
                    </div>
                    {revealedRawKey && (
                      <p className="text-xs text-amber-300">
                        Uložte si tento klíč hned teď. V databázi je uložen pouze jeho SHA-256 otisk a plná hodnota se po zavření už nezobrazí.
                      </p>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void saveWebhookUrl(webhookInput.trim() || null);
                      }}
                      className="flex flex-wrap items-center gap-2 border-t border-zinc-800/80 pt-3"
                    >
                      <input
                        type="url"
                        value={webhookInput}
                        onChange={(e) => setWebhookInput(e.target.value)}
                        placeholder={studioKey?.webhookUrl || 'https://vas-server.cz/webhook (volitelné)'}
                        className="min-w-[220px] flex-1 rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-500"
                      >
                        Uložit webhook
                      </button>
                      <button
                        type="button"
                        onClick={() => void sendTestHybridEvent()}
                        className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-500"
                      >
                        <Send className="h-3 w-3 text-amber-400" />
                        Test event
                      </button>
                    </form>
                  </>
                )}
              </section>

              <section className="space-y-3 border border-zinc-800 bg-[#141820] p-5">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Generátor požadavků a ukázek volání (/v1/*)
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Všechna volání přijímají{' '}
                    <code className="font-mono text-zinc-300">Authorization: Bearer of_master_...</code>{' '}
                    nebo <code className="font-mono text-zinc-300">x-omniframe-key</code>.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {BUILTIN_ENDPOINTS.map((ep) => (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => setSelectedEndpoint(ep.id)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        selectedEndpoint === ep.id
                          ? 'bg-amber-500 text-zinc-950'
                          : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                      }`}
                    >
                      {ep.title}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                  <span>
                    <strong className="font-mono text-amber-400">{activeEp.method}</strong>{' '}
                    <code className="font-mono text-zinc-200">{activeEp.path}</code>
                    <span className="mx-1.5 text-zinc-700">·</span>
                    <span>{activeEp.description}</span>
                  </span>
                  <div className="flex gap-1">
                    {(['curl', 'ts', 'py', 'openai'] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setSelectedLang(lang)}
                        className={`rounded px-2 py-1 text-[11px] font-medium uppercase ${
                          selectedLang === lang
                            ? 'bg-zinc-200 text-zinc-950'
                            : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative overflow-hidden border border-zinc-800 bg-[#0B0D10]">
                  <button
                    type="button"
                    onClick={() => copyText('snippet', generatedSnippet)}
                    className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded bg-zinc-900/90 px-2.5 py-1 text-[11px] text-zinc-300 hover:text-white"
                  >
                    {copiedId === 'snippet' ? <Check className="h-3 w-3 text-amber-400" /> : <Copy className="h-3 w-3" />}
                    {copiedId === 'snippet' ? 'Hotovo' : 'Kopírovat'}
                  </button>
                  <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-zinc-200">
                    {generatedSnippet}
                  </pre>
                </div>
              </section>
            </>
          )}

          {/* TAB 2: CUSTOM ENDPOINT BUILDER (/v1/custom/*) */}
          {activeTab === 'custom' && (
            <div className={isPage ? 'grid gap-6 lg:grid-cols-12' : 'space-y-6'}>
              <form
                onSubmit={(e) => void handleCreateEndpoint(e)}
                className={`space-y-4 border border-zinc-800 bg-[#141820] p-5 ${
                  isPage ? 'lg:col-span-5' : ''
                }`}
              >
                <div className="flex items-center gap-2">
                  <Plus className="h-4 w-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Nový vlastní endpoint (/v1/custom/*)
                  </h3>
                </div>

                {!authUser && (
                  <div className="flex items-center justify-between gap-3 border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <span>Pro vytváření a ukládání vlastních rout se přihlaste Google účtem.</span>
                    <button
                      type="button"
                      onClick={() => void signIn()}
                      className="shrink-0 rounded bg-amber-500 px-3 py-1 font-semibold text-zinc-950"
                    >
                      Přihlásit se
                    </button>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-xs">
                    <span className="text-zinc-400">Název endpointu</span>
                    <input
                      type="text"
                      required
                      value={epName}
                      onChange={(e) => {
                        setEpName(e.target.value);
                        if (!epSlug) {
                          setEpSlug(
                            e.target.value
                              .toLowerCase()
                              .normalize('NFD')
                              .replace(/[\u0300-\u036f]/g, '')
                              .replace(/[^a-z0-9]+/g, '-')
                              .replace(/^-|-$/g, '')
                              .slice(0, 40)
                          );
                        }
                      }}
                      placeholder="Např. Reklamní spot 4K"
                      className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-zinc-400">Slug URL</span>
                    <input
                      type="text"
                      required
                      value={epSlug}
                      onChange={(e) => setEpSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, ''))}
                      placeholder="reklamni-spot"
                      className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 font-mono text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                    />
                  </label>
                </div>

                <div className="text-[11px] font-mono text-zinc-500">
                  Cesta: <span className="text-amber-300">POST /v1/custom/{epSlug || 'vas-slug'}</span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-xs">
                    <span className="text-zinc-400">Typ akce</span>
                    <select
                      value={epType}
                      onChange={(e) => {
                        const t = e.target.value as CustomEndpointTargetType;
                        setEpType(t);
                        if (t === 'prompt') setEpModelId('lmstudio-llama3');
                        else if (t === 'image') setEpModelId('flux-1-dev');
                        else if (t === 'video') setEpModelId('own-seedance-2.5-pro');
                        else if (t === 'audio') setEpModelId('f5-tts');
                      }}
                      className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                    >
                      {(Object.keys(TARGET_TYPE_LABELS) as CustomEndpointTargetType[]).map((k) => (
                        <option key={k} value={k}>
                          {TARGET_TYPE_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-zinc-400">Výchozí poměr stran</span>
                    <select
                      value={epAspect}
                      onChange={(e) => setEpAspect(e.target.value as AspectRatio)}
                      className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                    >
                      {(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'] as AspectRatio[]).map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {epType !== 'pipeline' && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-zinc-400">Model</span>
                    <select
                      value={epModelId}
                      onChange={(e) => setEpModelId(e.target.value)}
                      className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                    >
                      {MODELS_REGISTRY.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.category})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="block space-y-1 text-xs">
                  <span className="text-zinc-400">Šablona promptu (proměnná {'{{input}}'})</span>
                  <textarea
                    rows={3}
                    value={epTemplate}
                    onChange={(e) => setEpTemplate(e.target.value)}
                    className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 font-mono text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                  />
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="text-zinc-400">Popis (zobrazí se v OpenAPI i FastAPI)</span>
                  <input
                    type="text"
                    value={epDesc}
                    onChange={(e) => setEpDesc(e.target.value)}
                    placeholder="Krátký popis pro dokumentaci"
                    className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                  />
                </label>

                <button
                  type="submit"
                  disabled={!authUser || creatingEp}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {creatingEp ? 'Ukládám...' : 'Vytvořit endpoint'}
                </button>
              </form>

              <div className={`space-y-4 ${isPage ? 'lg:col-span-7' : ''}`}>
                <section className="space-y-3 border border-zinc-800 bg-[#141820] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-zinc-100">
                      Moje aktivní endpointy ({customEndpoints.length})
                    </h3>
                    <input
                      type="text"
                      value={testInput}
                      onChange={(e) => setTestInput(e.target.value)}
                      placeholder="Testovací vstup {{input}}"
                      className="min-w-[200px] flex-1 rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-1.5 text-xs text-zinc-200 focus:border-amber-500 focus:outline-none sm:max-w-xs"
                    />
                  </div>

                  {customEndpoints.length === 0 ? (
                    <p className="py-8 text-center text-xs text-zinc-500">
                      Zatím nemáte žádný vlastní endpoint. Vytvořte první routu vlevo a okamžitě se přidá do `/v1/custom/*`, OpenAPI 3.1 i FastAPI exportu.
                    </p>
                  ) : (
                    <div className="divide-y divide-zinc-800/80 border-t border-zinc-800/80">
                      {customEndpoints.map((ep) => (
                        <div key={ep.id} className="space-y-2 py-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-semibold text-zinc-100">{ep.name}</span>
                                <code className="font-mono text-amber-300">
                                  POST /v1/custom/{ep.slug}
                                </code>
                                {!ep.enabled && (
                                  <span className="text-[11px] text-zinc-500">(pozastaveno)</span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] text-zinc-400">
                                {TARGET_TYPE_LABELS[ep.targetType]} · {ep.modelId} ·{' '}
                                <span className="font-mono tabular-nums">{ep.callCount} volání</span>
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleRunEndpointTest(ep)}
                                disabled={testingEpId === ep.id}
                                className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-60"
                              >
                                <Play className="h-3 w-3" />
                                {testingEpId === ep.id ? 'Testuji...' : 'Spustit test'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  copyText(
                                    ep.id,
                                    `curl -X POST "${baseUrl}/v1/custom/${ep.slug}" -H "Authorization: Bearer ${displayToken}" -H "Content-Type: application/json" -d '${JSON.stringify({ input: testInput })}'`
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] text-zinc-200 hover:border-zinc-500"
                              >
                                {copiedId === ep.id ? <Check className="h-3 w-3 text-amber-400" /> : <Copy className="h-3 w-3" />}
                                cURL
                              </button>
                              <button
                                type="button"
                                onClick={() => void toggleCustomEndpoint(ep.id, !ep.enabled)}
                                className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] text-zinc-300 hover:border-zinc-500"
                              >
                                {ep.enabled ? 'Vypnout' : 'Zapnout'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void deleteCustomEndpoint(ep.id)}
                                aria-label="Smazat endpoint"
                                className="rounded-md border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:border-red-900 hover:text-red-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {testResult && (
                  <section className="space-y-2 border border-zinc-800 bg-[#141820] p-5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-zinc-200">
                        {testResult.endpoint} · HTTP {testResult.status}
                      </span>
                      <span className="font-mono tabular-nums text-amber-400">
                        {testResult.latencyMs} ms
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400">
                      Renderovaný prompt: <span className="text-zinc-200">{testResult.renderedPrompt}</span>
                    </p>
                    <pre className="max-h-72 overflow-auto border border-zinc-800 bg-[#0B0D10] p-3 font-mono text-[11px] leading-relaxed text-zinc-200">
                      {JSON.stringify(testResult.response, null, 2)}
                    </pre>
                  </section>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: SINGLE-CALL PIPELINE CHAINING */}
          {activeTab === 'pipeline' && (
            <div className={isPage ? 'grid gap-6 lg:grid-cols-12' : 'space-y-6'}>
              <section
                className={`space-y-4 border border-zinc-800 bg-[#141820] p-5 ${
                  isPage ? 'lg:col-span-6' : ''
                }`}
              >
                <div className="flex items-center gap-2">
                  <Workflow className="h-4 w-4 text-amber-400" />
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-100">
                      Řetězení celé pipeline jedním voláním
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Text → Obrázek → Video → Zvuk → Upscale přes <code className="font-mono text-zinc-300">POST /v1/pipelines/run</code>
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="space-y-1 text-xs sm:col-span-2">
                    <span className="text-zinc-400">Název běhu</span>
                    <input
                      type="text"
                      value={pipeName}
                      onChange={(e) => setPipeName(e.target.value)}
                      className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-zinc-400">Poměr stran</span>
                    <select
                      value={pipeAspect}
                      onChange={(e) => setPipeAspect(e.target.value as AspectRatio)}
                      className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                    >
                      {(['16:9', '9:16', '1:1', '4:3', '21:9'] as AspectRatio[]).map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block space-y-1 text-xs">
                  <span className="text-zinc-400">Vstupní zadání (prompt)</span>
                  <textarea
                    rows={3}
                    value={pipePrompt}
                    onChange={(e) => setPipePrompt(e.target.value)}
                    className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                  />
                </label>

                <div className="space-y-2 border-t border-zinc-800/80 pt-3">
                  {pipeSteps.map((step, idx) => (
                    <div key={step.kind}>
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 border px-3 py-2 ${
                          step.enabled
                            ? 'border-zinc-700 bg-[#0B0D10]'
                            : 'border-zinc-800/70 bg-[#0E1015] opacity-60'
                        }`}
                      >
                        <label className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                          <input
                            type="checkbox"
                            checked={step.enabled}
                            onChange={(e) => {
                              const next = [...pipeSteps];
                              next[idx] = { ...step, enabled: e.target.checked };
                              setPipeSteps(next);
                            }}
                            className="accent-amber-500"
                          />
                          {STEP_KIND_LABELS[step.kind]}
                        </label>
                        <select
                          value={step.modelId}
                          onChange={(e) => {
                            const next = [...pipeSteps];
                            next[idx] = { ...step, modelId: e.target.value };
                            setPipeSteps(next);
                          }}
                          className="rounded border border-zinc-800 bg-[#141820] px-2.5 py-1 text-[11px] text-zinc-200 focus:border-amber-500 focus:outline-none"
                        >
                          {STEP_MODEL_OPTIONS[step.kind].map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      {idx < pipeSteps.length - 1 && (
                        <div className="flex justify-center py-0.5 text-zinc-700">
                          <ArrowDown className="h-3.5 w-3.5" />
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={runningPipeline || activeStepsPayload.length === 0}
                    onClick={() => void handleRunPipeline()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-amber-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {runningPipeline
                      ? 'Pipeline běží...'
                      : `Spustit pipeline (${activeStepsPayload.length} kroků)`}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        'pipe-curl',
                        `curl -X POST "${baseUrl}/v1/pipelines/run" \\\n  -H "Authorization: Bearer ${displayToken}" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify({
                          name: pipeName,
                          prompt: pipePrompt,
                          aspect_ratio: pipeAspect,
                          steps: activeStepsPayload,
                        })}'`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-xs text-zinc-200 hover:border-zinc-500"
                  >
                    {copiedId === 'pipe-curl' ? <Check className="h-3.5 w-3.5 text-amber-400" /> : <Copy className="h-3.5 w-3.5" />}
                    Kopírovat cURL
                  </button>
                </div>
              </section>

              <div className={`space-y-4 ${isPage ? 'lg:col-span-6' : ''}`}>
                {lastPipelineResult && (
                  <section className="space-y-2 border border-zinc-800 bg-[#141820] p-5">
                    <h4 className="text-xs font-semibold text-amber-300">Finální vylepšený prompt</h4>
                    <p className="text-xs leading-relaxed text-zinc-200">
                      {lastPipelineResult.finalPrompt}
                    </p>
                  </section>
                )}

                <section className="space-y-3 border border-zinc-800 bg-[#141820] p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-zinc-100">Historie běhů pipeline</h3>
                    <span className="font-mono text-xs tabular-nums text-zinc-500">
                      {pipelineRuns.length} záznamů
                    </span>
                  </div>

                  {pipelineRuns.length === 0 ? (
                    <p className="py-8 text-center text-xs text-zinc-500">
                      Zatím nebyla spuštěna žádná řetězená pipeline. Každý krok se živě zapíše do SSE streamu eventů.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {pipelineRuns.map((run) => (
                        <div key={run.id} className="space-y-2 border border-zinc-800 bg-[#0B0D10] p-3.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-zinc-100">{run.name}</span>
                            <span className="font-mono tabular-nums text-amber-400">
                              {run.status} · {run.totalLatencyMs} ms
                            </span>
                          </div>
                          <p className="truncate text-[11px] text-zinc-400">{run.inputPrompt}</p>
                          <div className="space-y-1 border-t border-zinc-800/80 pt-2">
                            {run.steps.map((st, sIdx) => (
                              <div
                                key={`${run.id}-${sIdx}`}
                                className="flex items-center justify-between gap-3 text-[11px]"
                              >
                                <span className="truncate text-zinc-300">
                                  <strong className="font-mono uppercase text-zinc-100">{st.kind}</strong>{' '}
                                  · {st.modelId} — {st.outputSummary}
                                </span>
                                <span className="shrink-0 font-mono tabular-nums text-zinc-500">
                                  {st.latencyMs}ms
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* TAB 4: OPENAPI 3.1 & FASTAPI PYTHON EXPORT */}
          {activeTab === 'specs' && (
            <section className="space-y-4 border border-zinc-800 bg-[#141820] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Code2 className="h-4 w-4 text-amber-400" />
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-100">
                      Kompletní OpenAPI 3.1 & FastAPI Export
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Automaticky zahrnuje všechny /v1/* routy, pipeline i vašich {customEndpoints.length} vlastních endpointů.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSpecMode('openapi')}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                      specMode === 'openapi'
                        ? 'bg-amber-500 text-zinc-950'
                        : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    OpenAPI 3.1 JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpecMode('fastapi')}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                      specMode === 'fastapi'
                        ? 'bg-amber-500 text-zinc-950'
                        : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    FastAPI (Python)
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText('spec', specContent)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-500"
                  >
                    {copiedId === 'spec' ? <Check className="h-3.5 w-3.5 text-amber-400" /> : <Copy className="h-3.5 w-3.5" />}
                    Kopírovat
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      specMode === 'openapi'
                        ? downloadFile('omniframe-openapi.json', specContent, 'application/json')
                        : downloadFile('omniframe_fastapi.py', specContent, 'text/x-python')
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Stáhnout
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-[11px] font-mono text-zinc-400">
                <span>JSON: {baseUrl}/openapi.json</span>
                <span>FastAPI: {baseUrl}/v1/export/fastapi.py</span>
              </div>

              <pre className="max-h-[540px] overflow-auto border border-zinc-800 bg-[#0B0D10] p-4 font-mono text-[11px] leading-relaxed text-zinc-200">
                {loadingSpec ? 'Generuji živou specifikaci...' : specContent}
              </pre>
            </section>
          )}

          {/* TAB 5: LIVE HYBRID EVENTS + FILTER + REPLAY */}
          {activeTab === 'events' && (
            <section className="space-y-4 border border-zinc-800 bg-[#141820] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Živý proud serverových eventů (SSE)
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Filtrování podle zdroje a okamžité opakované odeslání (Replay) přes webhook.
                  </p>
                </div>
                <span className="font-mono text-xs tabular-nums text-zinc-500">
                  {filteredEvents.length} / {hybridEvents.length} záznamů
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(['all', 'pipeline', 'gateway', 'webhook', 'studio'] as const).map((src) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setEventSourceFilter(src)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${
                      eventSourceFilter === src
                        ? 'bg-amber-500 text-zinc-950'
                        : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {src === 'all' ? 'Vše' : src}
                  </button>
                ))}
                <input
                  type="search"
                  value={eventSearch}
                  onChange={(e) => setEventSearch(e.target.value)}
                  placeholder="Hledat event nebo endpoint..."
                  className="min-w-[180px] flex-1 rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-1.5 text-xs text-zinc-200 focus:border-amber-500 focus:outline-none"
                />
              </div>

              {filteredEvents.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500">
                  Žádné zachycené eventy pro zvolený filtr. Spusťte pipeline, custom endpoint nebo testovací event.
                </p>
              ) : (
                <div className="divide-y divide-zinc-800/80 border-t border-zinc-800/80">
                  {filteredEvents.slice(0, 30).map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-start justify-between gap-4 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-zinc-200">
                          {ev.eventType}
                          <span className="mx-1.5 text-zinc-700">·</span>
                          <span className="text-zinc-400">
                            {ev.method} {ev.endpoint}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-zinc-500">{ev.payloadSummary}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <div className="text-right font-mono tabular-nums text-zinc-400">
                          <div>
                            {ev.statusCode} · {ev.latencyMs}ms
                          </div>
                          <div className="mt-0.5 text-[11px] text-zinc-500">
                            {ev.webhookStatus !== 'none' ? `hook: ${ev.webhookStatus}` : ev.source}
                          </div>
                        </div>
                        {authUser && (
                          <button
                            type="button"
                            onClick={() => handleReplay(ev)}
                            title="Znovu odeslat event"
                            className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 hover:border-amber-500/60 hover:text-amber-300"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Replay
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* TAB 6: GUIDES & BEGINNER MANUAL */}
          {activeTab === 'guides' && (
            <div className="space-y-5">
              <section className="space-y-3 border border-zinc-800 bg-[#141820] p-5">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Kompletní rychlý start pro začátečníky (8 sekcí zdarma)
                  </h3>
                </div>
                <ol className="space-y-2.5 text-xs leading-relaxed text-zinc-300">
                  <li>
                    <strong className="text-zinc-100">1. Přihlaste se účtem Google</strong> — vpravo nahoře klikněte na <em>Přihlásit se</em>. Odemkne se ukládání projektů Dreamina, vlastních nástrojů, LoRA modelů, endpointů a osobního Master Key.
                  </li>
                  <li>
                    <strong className="text-zinc-100">2. Osobní klíč (Master Key)</strong> — v záložce <em>Klíč & Brána</em> vygenerujte <code className="font-mono text-amber-300">of_master_*</code>. Nahrazuje všechny placené API klíče a v databázi je uložen pouze jeho SHA-256 otisk.
                  </li>
                  <li>
                    <strong className="text-zinc-100">3. Kino & OWN-Seedance 2.5 PRO</strong> — vložte Start/End snímek, referenci postavy nebo audio stopu, nastavte batch 1–8 variant (náhodné seedy nebo offset +1/+10/+100) a porovnejte až 4 klipy synchronně vedle sebe se <em>Zpět (Undo)</em>.
                  </li>
                  <li>
                    <strong className="text-zinc-100">4. Dreamina Studio (klon CapCut)</strong> — skládejte video, titulky a hudbu ve více-stopé ose, zarovnejte klipy tlačítkem <em>Střih na beat (BPM)</em>, vyzkoušejte <em>Text-to-Template</em>, <em>Lip-Sync Avatar</em> a <em>Motion Brush</em>. Export pro TikTok/Reels/Shorts je bez vodoznaku.
                  </li>
                  <li>
                    <strong className="text-zinc-100">5. AI Nástroje & OSINT + Chytrý doporučovač</strong> — v horní liště otevřete <em>Chytrý doporučovač</em> nebo 8. sekci <em>AI Nástroje & OSINT</em>: reálný DNS/TLS/HTTP/RDAP audit (SSRF-safe), prohlížečový EXIF čistič, živý HuggingFace vyhledávač i přidání vlastních nástrojů do PostgreSQL.
                  </li>
                </ol>
              </section>

              <section className="space-y-3 border border-zinc-800 bg-[#141820] p-5">
                <h3 className="text-sm font-semibold text-zinc-100">
                  Spuštění na vlastním PC (Docker Compose profily: bez GPU / Ollama / Plné GPU)
                </h3>
                <p className="text-xs leading-relaxed text-zinc-400">
                  Když lokální služby neběží, studio automaticky funguje v režimu živé simulace zdarma. Pro lokální open-weight inference použijte připravené profily:
                </p>
                <pre className="overflow-x-auto border border-zinc-800 bg-[#0B0D10] p-3.5 font-mono text-[11px] leading-relaxed text-zinc-200">{`# 1. Stáhněte open-weight modely (FLUX Kontext, LTX-Video, Whisper, Kokoro, 3D...)
bash workers/comfy-gpu/download_models.sh

# 2. Základní provoz bez GPU (OmniFrame + PostgreSQL + Redis)
docker compose up --build

# 3. S lokální Ollamou (DeepSeek-R1, Qwen 2.5 Coder, BGE-M3)
docker compose --profile ollama up --build

# 4. Plný GPU stack (ComfyUI + Ollama + vLLM)
docker compose --profile gpu up --build`}</pre>
              </section>

              <section className="space-y-3 border border-zinc-800 bg-[#141820] p-5">
                <h3 className="text-sm font-semibold text-zinc-100">
                  Free-Tier cloudové nasazení (prakticky za 0 Kč / měsíc)
                </h3>
                <div className="grid gap-2 text-xs leading-relaxed text-zinc-400 sm:grid-cols-2">
                  <div className="border border-zinc-800/80 bg-[#0B0D10] p-3">
                    <div className="font-semibold text-zinc-200">Web + Express API</div>
                    <p>Google Cloud Run, Render, Railway nebo Fly.io (<code className="font-mono text-zinc-300">npm run build</code> → <code className="font-mono text-zinc-300">node server.ts</code>).</p>
                  </div>
                  <div className="border border-zinc-800/80 bg-[#0B0D10] p-3">
                    <div className="font-semibold text-zinc-200">PostgreSQL + Auth</div>
                    <p>Neon.tech / Supabase Free / Cloud SQL + Firebase Auth Spark (Google Sign-In zdarma).</p>
                  </div>
                  <div className="border border-zinc-800/80 bg-[#0B0D10] p-3">
                    <div className="font-semibold text-zinc-200">Úložiště médií</div>
                    <p>Cloudflare R2 (10 GB zdarma, nulový egress) přes <code className="font-mono text-zinc-300">STORAGE_PROVIDER=r2</code>.</p>
                  </div>
                  <div className="border border-zinc-800/80 bg-[#0B0D10] p-3">
                    <div className="font-semibold text-zinc-200">Propojení vlastního GPU</div>
                    <p>Vystavte lokální ComfyUI nebo Ollamu přes bezplatný Cloudflare Tunnel a zadejte URL do <code className="font-mono text-zinc-300">.env</code>.</p>
                  </div>
                </div>
              </section>

              <section className="space-y-3 border border-zinc-800 bg-[#141820] p-5">
                <h3 className="text-sm font-semibold text-zinc-100">Časté dotazy (FAQ)</h3>
                <div className="space-y-2.5 text-xs leading-relaxed text-zinc-400">
                  <div>
                    <p className="font-semibold text-zinc-200">Existuje ve studiu nějaký placený externí API model?</p>
                    <p>Ne — všechny externí API adaptéry byly nahrazeny čistě Open-Weight alternativami (LTX-Video Open, FLUX.1 Kontext Open). Celý katalog má 32 bezplatných modelů.</p>
                  </div>
                  <div>
                    <p className="font-semibold text-zinc-200">Jak napojím vlastní aplikaci nebo Python / FastAPI?</p>
                    <p>Otevřete záložku <em>OpenAPI / FastAPI</em>, stáhněte <code className="font-mono text-zinc-300">omniframe_fastapi.py</code> a nastavte <code className="font-mono text-zinc-300">OMNIFRAME_MASTER_KEY</code>. Soubor zahrnuje všech 37 cest včetně OSINT, Dreamina i vašich vlastních <code className="font-mono text-zinc-300">/v1/custom/*</code> endpointů.</p>
                  </div>
                  <div>
                    <p className="font-semibold text-zinc-200">Jsou OSINT nástroje a nahrávání fotek do EXIF čističe bezpečné?</p>
                    <p>Ano — serverový OSINT scanner blokuje všechny privátní IP rozsahy a localhost proti SSRF a EXIF inspektor/čistič běží 100 % lokálně ve vašem prohlížeči.</p>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

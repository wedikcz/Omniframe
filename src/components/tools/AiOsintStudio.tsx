import { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  HardDrive,
  Lock,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MODELS_REGISTRY } from '../../config/models.registry.ts';
import { authFetch } from '../../lib/firebase.ts';
import type { AiToolOrigin, CustomAiToolDTO, StudioMode } from '../../lib/studioTypes.ts';
import { useSuperStudioStore } from '../../stores/useSuperStudioStore.ts';

type ToolsTab = 'hub' | 'osint' | 'hf' | 'docs3d';

interface HfModelItem {
  id: string;
  author: string;
  pipelineTag: string | null;
  downloads: number;
  likes: number;
  license: string;
  url: string;
}

const ORIGIN_LABELS: Record<AiToolOrigin | 'all', string> = {
  all: 'Vše zdarma',
  open_weight: 'Open-Weight',
  osint: 'OSINT',
  self_hosted: 'Vlastní (Ollama/Comfy)',
  browser: 'Prohlížeč',
  custom: 'Moje vlastní',
};

const QUICK_OPEN_TOOLS = [
  {
    id: 't-whisper',
    title: 'Whisper Large v3 Turbo',
    modelId: 'whisper-large-v3-turbo',
    origin: 'open_weight' as AiToolOrigin,
    license: 'MIT',
    cmd: 'pip install faster-whisper',
    desc: 'Český přepis zvuku a videa na text s časovými značkami.',
    targetMode: 'audio' as StudioMode,
  },
  {
    id: 't-deepseek',
    title: 'DeepSeek-R1 Distill 14B',
    modelId: 'deepseek-r1-14b',
    origin: 'open_weight' as AiToolOrigin,
    license: 'MIT',
    cmd: 'ollama run deepseek-r1:14b',
    desc: 'Hluboké uvažování, OSINT syntéza a plánování úplně zdarma.',
    targetMode: 'api' as StudioMode,
  },
  {
    id: 't-qwen',
    title: 'Qwen 2.5 Coder 32B',
    modelId: 'qwen25-coder-32b',
    origin: 'open_weight' as AiToolOrigin,
    license: 'Apache-2.0',
    cmd: 'ollama run qwen2.5-coder:32b',
    desc: 'Generování kódu, FastAPI endpointů a skriptů bez API poplatků.',
    targetMode: 'api' as StudioMode,
  },
  {
    id: 't-kokoro',
    title: 'Kokoro-82M TTS',
    modelId: 'kokoro-82m-tts',
    origin: 'browser' as AiToolOrigin,
    license: 'Apache-2.0',
    cmd: 'pip install kokoro soundfile',
    desc: 'Ultrarychlá open-weight syntéza hlasu (82M parametrů).',
    targetMode: 'audio' as StudioMode,
  },
  {
    id: 't-rmbg',
    title: 'BRIA RMBG-2.0',
    modelId: 'rmbg-2.0',
    origin: 'open_weight' as AiToolOrigin,
    license: 'Open-Weight',
    cmd: 'ComfyUI-BRIA_AI-RMBG',
    desc: 'Odebrání pozadí s přesnými okraji vlasů a alfa kanálem.',
    targetMode: 'canvas' as StudioMode,
  },
  {
    id: 't-hunyuan3d',
    title: 'Hunyuan3D 2.0',
    modelId: 'hunyuan3d-2',
    origin: 'open_weight' as AiToolOrigin,
    license: 'Open-Weight',
    cmd: 'huggingface-cli download tencent/Hunyuan3D-2',
    desc: 'Převod jednoho obrázku na 3D síť s PBR texturami (GLB/OBJ).',
    targetMode: 'tools' as StudioMode,
  },
  {
    id: 't-trellis',
    title: 'Microsoft TRELLIS 3D',
    modelId: 'trellis-3d',
    origin: 'open_weight' as AiToolOrigin,
    license: 'MIT',
    cmd: 'huggingface-cli download microsoft/TRELLIS-image-large',
    desc: 'Otevřený MIT generátor 3D modelů a Gaussian Splatů.',
    targetMode: 'tools' as StudioMode,
  },
  {
    id: 't-ocr',
    title: 'PaddleOCR + Docling',
    modelId: 'paddleocr-docling',
    origin: 'open_weight' as AiToolOrigin,
    license: 'Apache-2.0 / MIT',
    cmd: 'pip install docling',
    desc: 'Převod PDF dokumentů, skenů a tabulek do čistého Markdownu.',
    targetMode: 'tools' as StudioMode,
  },
];

export function AiOsintStudio() {
  const authUser = useSuperStudioStore((s) => s.authUser);
  const selectModel = useSuperStudioStore((s) => s.selectModel);
  const setMode = useSuperStudioStore((s) => s.setMode);

  const [tab, setTab] = useState<ToolsTab>('hub');
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Hub & Custom tools state
  const [originFilter, setOriginFilter] = useState<AiToolOrigin | 'all'>('all');
  const [hubSearch, setHubSearch] = useState('');
  const [customTools, setCustomTools] = useState<CustomAiToolDTO[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formOrigin, setFormOrigin] = useState<AiToolOrigin>('custom');
  const [formLicense, setFormLicense] = useState('MIT / Zdarma');
  const [formRunMode, setFormRunMode] = useState<CustomAiToolDTO['runMode']>('local_ollama');
  const [formUrl, setFormUrl] = useState('');
  const [formRepo, setFormRepo] = useState('');

  // OSINT state
  const [domainInput, setDomainInput] = useState('example.com');
  const [osintBusy, setOsintBusy] = useState(false);
  const [dnsResult, setDnsResult] = useState<Record<string, unknown> | null>(null);
  const [tlsResult, setTlsResult] = useState<Record<string, unknown> | null>(null);
  const [headersResult, setHeadersResult] = useState<Record<string, unknown> | null>(null);
  const [rdapResult, setRdapResult] = useState<Record<string, unknown> | null>(null);

  // Browser-only EXIF metadata inspector + cleaner
  const [exifInfo, setExifInfo] = useState<{
    name: string;
    sizeKb: number;
    type: string;
    width: number;
    height: number;
    hasExifMarker: boolean;
    hasXmpMarker: boolean;
    previewUrl: string;
  } | null>(null);

  // HuggingFace search
  const [hfQuery, setHfQuery] = useState('deepseek');
  const [hfTask, setHfTask] = useState('all');
  const [hfResults, setHfResults] = useState<HfModelItem[]>([]);
  const [hfBusy, setHfBusy] = useState(false);

  // Browser-only document cleaner -> Markdown
  const [rawDocText, setRawDocText] = useState(
    'Nadpis reportu\n\nToto je ukázkový text z PDF nebo webu.\n- Bod jedna: všechno zdarma\n- Bod dva: čistý Markdown bez poplatků'
  );

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((curr) => (curr === msg ? null : curr)), 4000);
  };

  const copyText = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1800);
  };

  useEffect(() => {
    if (!authUser) {
      setCustomTools([]);
      return;
    }
    let active = true;
    authFetch('/api/tools/custom')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && Array.isArray(d?.tools)) setCustomTools(d.tools);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authUser]);

  const handleAddCustomTool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) {
      flash('Pro uložení vlastního nástroje do databáze se přihlaste přes Google.');
      return;
    }
    try {
      const res = await authFetch('/api/tools/custom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formName.trim(),
          description: formDesc.trim(),
          origin: formOrigin,
          license: formLicense.trim() || 'Zdarma',
          runMode: formRunMode,
          endpointUrl: formUrl.trim() || null,
          modelRepo: formRepo.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Uložení selhalo.');
      setCustomTools((prev) => [data.tool, ...prev]);
      setFormName('');
      setFormDesc('');
      setFormUrl('');
      setFormRepo('');
      setAddOpen(false);
      flash(`Nástroj „${data.tool.name}“ uložen do Cloud SQL.`);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Nepodařilo se uložit nástroj.');
    }
  };

  const handleDeleteCustomTool = async (id: string) => {
    const res = await authFetch(`/api/tools/custom/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setCustomTools((prev) => prev.filter((t) => t.id !== id));
      flash('Vlastní nástroj smazán.');
    }
  };

  const handleRunOsint = async (kind: 'all' | 'dns' | 'tls' | 'headers' | 'rdap') => {
    const dom = domainInput.trim();
    if (!dom) return;
    setOsintBusy(true);
    try {
      const runOne = async (path: string) => {
        const res = await fetch(`/api/osint/${path}?domain=${encodeURIComponent(dom)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `${path.toUpperCase()} selhalo`);
        return data;
      };
      if (kind === 'all' || kind === 'dns') setDnsResult(await runOne('dns'));
      if (kind === 'all' || kind === 'tls') setTlsResult(await runOne('tls'));
      if (kind === 'all' || kind === 'headers') setHeadersResult(await runOne('headers'));
      if (kind === 'all' || kind === 'rdap') {
        try {
          setRdapResult(await runOne('rdap'));
        } catch (err) {
          setRdapResult({ error: err instanceof Error ? err.message : 'RDAP nedostupné' });
        }
      }
      flash(`OSINT analýza pro „${dom}“ dokončena.`);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'OSINT dotaz selhal.');
    } finally {
      setOsintBusy(false);
    }
  };

  const handleInspectImageExif = async (file: File) => {
    const buf = await file.arrayBuffer();
    const textSlice = new TextDecoder('latin1').decode(new Uint8Array(buf.slice(0, 65536)));
    const hasExifMarker = textSlice.includes('Exif\0\0') || textSlice.includes('EXIF');
    const hasXmpMarker = textSlice.includes('http://ns.adobe.com/xap/');
    const previewUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setExifInfo({
        name: file.name,
        sizeKb: Math.round(file.size / 1024),
        type: file.type || 'image/*',
        width: img.naturalWidth,
        height: img.naturalHeight,
        hasExifMarker,
        hasXmpMarker,
        previewUrl,
      });
    };
    img.src = previewUrl;
  };

  const handleStripExifDownload = () => {
    if (!exifInfo) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `clean-${exifInfo.name.replace(/\.[^.]+$/, '')}.png`;
        a.click();
        URL.revokeObjectURL(url);
        flash('Vyčištěný obrázek bez EXIF/GPS metadat stažen.');
      }, 'image/png');
    };
    img.src = exifInfo.previewUrl;
  };

  const handleSearchHf = async () => {
    setHfBusy(true);
    try {
      const res = await fetch(
        `/api/osint/hf-models?q=${encodeURIComponent(hfQuery.trim())}&task=${encodeURIComponent(
          hfTask
        )}&limit=12`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'HuggingFace vyhledávání selhalo.');
      setHfResults(data.models || []);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'HuggingFace API nedostupné.');
    } finally {
      setHfBusy(false);
    }
  };

  const handleSaveHfAsCustom = async (item: HfModelItem) => {
    if (!authUser) {
      flash('Pro uložení modelu z HuggingFace se prosím přihlaste přes Google.');
      return;
    }
    const res = await authFetch('/api/tools/custom', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: item.id.split('/').pop() || item.id,
        description: `HuggingFace open-weight (${item.pipelineTag || 'obecný'}) · ${item.downloads.toLocaleString('cs-CZ')} stažení`,
        category: item.pipelineTag || 'open_weight',
        origin: 'open_weight',
        license: item.license,
        endpointUrl: item.url,
        modelRepo: item.id,
        runMode: 'local_comfyui',
      }),
    });
    const data = await res.json();
    if (res.ok && data.tool) {
      setCustomTools((prev) => [data.tool, ...prev]);
      flash(`Model ${item.id} uložen mezi vaše vlastní nástroje.`);
    } else {
      flash(data?.error || 'Nepodařilo se uložit model.');
    }
  };

  const markdownPreview = useMemo(() => {
    return rawDocText
      .split('\n')
      .map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return '';
        if (i === 0 && !trimmed.startsWith('#')) return `# ${trimmed}`;
        if (trimmed.startsWith('- ')) return trimmed;
        return trimmed;
      })
      .join('\n');
  }, [rawDocText]);

  const filteredQuickModels = useMemo(() => {
    const q = hubSearch.trim().toLowerCase();
    return MODELS_REGISTRY.filter((m) => {
      if (originFilter === 'custom') return false;
      if (originFilter !== 'all' && originFilter !== 'open_weight' && m.origin !== originFilter) {
        if (originFilter === 'self_hosted' && (m.provider === 'comfyui' || m.provider === 'ollama' || m.provider === 'lmstudio')) {
          // include
        } else {
          return false;
        }
      }
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.highlights.some((h) => h.toLowerCase().includes(q)) ||
        (m.license || '').toLowerCase().includes(q)
      );
    });
  }, [hubSearch, originFilter]);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#0B0D10] lg:overflow-hidden">
      {/* Záhlaví a záložky sekce AI Nástroje & OSINT */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 bg-[#0F1217] px-5 py-3">
        <div>
          <h1 className="text-sm font-semibold text-zinc-100">
            AI Nástroje, OSINT & Open-Weight Centrum
          </h1>
          <p className="text-xs text-zinc-400">
            Vše bez placených API klíčů · reálná OSINT data, lokální Ollama/ComfyUI, nástroje v prohlížeči i vlastní záznamy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'hub' as const, label: 'Rozcestník & Vlastní', Icon: Sparkles },
            { id: 'osint' as const, label: 'OSINT & EXIF', Icon: Shield },
            { id: 'hf' as const, label: 'HuggingFace Modely', Icon: Globe },
            { id: 'docs3d' as const, label: '3D, OCR & Přepis', Icon: Box },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === id
                  ? 'bg-amber-500 text-zinc-950'
                  : 'border border-zinc-800 bg-[#12151B] text-zinc-300 hover:border-zinc-600 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="shrink-0 border-b border-amber-500/30 bg-amber-500/10 px-5 py-1.5 text-xs text-amber-200">
          {notice}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-5">
        {tab === 'hub' && (
          <div className="mx-auto max-w-6xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative min-w-[240px] flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={hubSearch}
                  onChange={(e) => setHubSearch(e.target.value)}
                  placeholder="Hledat nástroj, model nebo licenci (MIT, Apache-2.0)..."
                  className="w-full rounded-md border border-zinc-800 bg-[#0F1217] py-2 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'open_weight', 'osint', 'self_hosted', 'browser', 'custom'] as const).map(
                  (key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setOriginFilter(key)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        originFilter === key
                          ? 'bg-zinc-100 text-zinc-950'
                          : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {ORIGIN_LABELS[key]}
                    </button>
                  )
                )}
                <button
                  type="button"
                  onClick={() => setAddOpen(true)}
                  className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Přidat vlastní nástroj
                </button>
              </div>
            </div>

            {/* Vlastní nástroje uložené v Cloud SQL */}
            {customTools.length > 0 && (originFilter === 'all' || originFilter === 'custom') && (
              <div className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-amber-400">
                  Moje vlastní nástroje & modely ({customTools.length})
                </h2>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {customTools.map((tool) => (
                    <div
                      key={tool.id}
                      className="flex flex-col justify-between gap-2 border border-amber-500/30 bg-[#0F1217] p-3.5 text-xs"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-zinc-100">{tool.name}</span>
                          <button
                            type="button"
                            onClick={() => void handleDeleteCustomTool(tool.id)}
                            className="text-zinc-500 hover:text-red-400"
                            title="Smazat"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-1 text-[11px] text-zinc-400">
                          {tool.description || 'Vlastní bezplatný nástroj.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-2 text-[10px]">
                        <span className="font-mono text-amber-300">{tool.license}</span>
                        {tool.endpointUrl && (
                          <a
                            href={tool.endpointUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300"
                          >
                            Otevřít <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Open-Weight & self-hosted katalog */}
            <div className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                Bezplatné Open-Weight & Self-Hosted modely ({filteredQuickModels.length})
              </h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {filteredQuickModels.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-col justify-between gap-3 border border-zinc-800 bg-[#0F1217] p-3.5 text-xs transition-colors hover:border-zinc-600"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-zinc-100">{m.name}</span>
                        <span className="shrink-0 font-mono text-[10px] text-emerald-400">
                          {m.vramTier}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                        {m.description}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {m.license && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                            {m.license}
                          </span>
                        )}
                        <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                          {m.provider}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t border-zinc-800/80 pt-2">
                      <span className="text-[10px] text-zinc-500">Zdarma · Bez API klíče</span>
                      <button
                        type="button"
                        onClick={() => selectModel(m.id)}
                        className="rounded bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-100 hover:bg-amber-500 hover:text-zinc-950"
                      >
                        Použít
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'osint' && (
          <div className="mx-auto max-w-6xl space-y-6">
            <div className="border border-zinc-800 bg-[#0F1217] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Globe className="h-4 w-4 text-amber-400" />
                <input
                  type="text"
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                  placeholder="Veřejná doména (např. seznam.cz nebo github.com)"
                  className="min-w-[220px] flex-1 rounded border border-zinc-800 bg-[#0B0D10] px-3 py-2 font-mono text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={osintBusy}
                  onClick={() => void handleRunOsint('all')}
                  className="rounded bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {osintBusy ? 'Analyzuji...' : 'Kompletní OSINT sken'}
                </button>
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-zinc-500">
                <Lock className="h-3 w-3 text-emerald-400" />
                Ochrana SSRF aktivní: skenují se výhradně veřejné domény přes DNS/TLS/HTTPS/RDAP (privátní IP jsou blokovány).
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* DNS */}
              <div className="border border-zinc-800 bg-[#0F1217] p-4 text-xs">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-zinc-100">DNS Záznamy (A, AAAA, MX, TXT, NS)</span>
                  <button
                    type="button"
                    onClick={() => void handleRunOsint('dns')}
                    className="text-[11px] text-amber-400 hover:underline"
                  >
                    Spustit
                  </button>
                </div>
                <pre className="max-h-60 overflow-auto rounded bg-[#0B0D10] p-3 font-mono text-[10px] text-zinc-300">
                  {dnsResult ? JSON.stringify(dnsResult, null, 2) : 'Klikněte na „Spustit“ nebo „Kompletní OSINT sken“.'}
                </pre>
              </div>

              {/* TLS */}
              <div className="border border-zinc-800 bg-[#0F1217] p-4 text-xs">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-zinc-100">TLS / SSL Certifikát (port 443)</span>
                  <button
                    type="button"
                    onClick={() => void handleRunOsint('tls')}
                    className="text-[11px] text-amber-400 hover:underline"
                  >
                    Spustit
                  </button>
                </div>
                <pre className="max-h-60 overflow-auto rounded bg-[#0B0D10] p-3 font-mono text-[10px] text-zinc-300">
                  {tlsResult ? JSON.stringify(tlsResult, null, 2) : 'Zobrazí vydavatele, platnost, protokol a SAN domény.'}
                </pre>
              </div>

              {/* HTTP Security Headers */}
              <div className="border border-zinc-800 bg-[#0F1217] p-4 text-xs">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-zinc-100">HTTP Bezpečnostní hlavičky</span>
                  {headersResult && typeof headersResult['grade'] === 'string' && (
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                      Známka {String(headersResult['grade'])} ({String(headersResult['score'])}/100)
                    </span>
                  )}
                </div>
                <pre className="max-h-60 overflow-auto rounded bg-[#0B0D10] p-3 font-mono text-[10px] text-zinc-300">
                  {headersResult ? JSON.stringify(headersResult, null, 2) : 'Kontroluje HSTS, CSP, X-Frame-Options, nosniff a další.'}
                </pre>
              </div>

              {/* RDAP / WHOIS */}
              <div className="border border-zinc-800 bg-[#0F1217] p-4 text-xs">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-zinc-100">RDAP / WHOIS Registr domény</span>
                  <button
                    type="button"
                    onClick={() => void handleRunOsint('rdap')}
                    className="text-[11px] text-amber-400 hover:underline"
                  >
                    Spustit
                  </button>
                </div>
                <pre className="max-h-60 overflow-auto rounded bg-[#0B0D10] p-3 font-mono text-[10px] text-zinc-300">
                  {rdapResult ? JSON.stringify(rdapResult, null, 2) : 'Veřejné RDAP.org API bez placeného klíče.'}
                </pre>
              </div>
            </div>

            {/* 100% browser EXIF inspector & metadata cleaner */}
            <div className="border border-emerald-500/30 bg-[#0F1217] p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-emerald-300">
                    EXIF / Metadata Inspektor & Čistič (100% v prohlížeči)
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Soubor se nikdy neodesílá na server. Zjistí přítomnost EXIF/XMP hlaviček a stáhne čistou kopii bez GPS a dat fotoaparátu.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400">
                  <Upload className="h-3.5 w-3.5" />
                  Vybrat obrázek
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleInspectImageExif(f);
                    }}
                  />
                </label>
              </div>

              {exifInfo && (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-[160px_1fr]">
                  <img
                    src={exifInfo.previewUrl}
                    alt={exifInfo.name}
                    className="h-32 w-full rounded border border-zinc-800 object-cover"
                  />
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                      <div className="rounded bg-[#0B0D10] p-2">
                        Rozměr: {exifInfo.width}×{exifInfo.height}px
                      </div>
                      <div className="rounded bg-[#0B0D10] p-2">
                        Velikost: {exifInfo.sizeKb} KB ({exifInfo.type})
                      </div>
                      <div className="rounded bg-[#0B0D10] p-2">
                        EXIF hlavička:{' '}
                        <span className={exifInfo.hasExifMarker ? 'text-amber-300' : 'text-emerald-400'}>
                          {exifInfo.hasExifMarker ? 'Nalezena' : 'Čisté'}
                        </span>
                      </div>
                      <div className="rounded bg-[#0B0D10] p-2">
                        XMP metadata:{' '}
                        <span className={exifInfo.hasXmpMarker ? 'text-amber-300' : 'text-emerald-400'}>
                          {exifInfo.hasXmpMarker ? 'Nalezena' : 'Čisté'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleStripExifDownload}
                      className="inline-flex items-center gap-1.5 rounded bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Stáhnout čisté PNG bez metadat
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'hf' && (
          <div className="mx-auto max-w-6xl space-y-4">
            <div className="flex flex-wrap items-center gap-2 border border-zinc-800 bg-[#0F1217] p-3">
              <input
                type="text"
                value={hfQuery}
                onChange={(e) => setHfQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleSearchHf()}
                placeholder="Hledat na HuggingFace (např. whisper, deepseek, flux, trellis, kokoro)..."
                className="min-w-[220px] flex-1 rounded border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
              <select
                value={hfTask}
                onChange={(e) => setHfTask(e.target.value)}
                className="rounded border border-zinc-800 bg-[#0B0D10] px-2.5 py-2 text-xs text-zinc-200"
              >
                <option value="all">Všechny úlohy</option>
                <option value="text-generation">LLM / Kód</option>
                <option value="text-to-image">Obraz (T2I)</option>
                <option value="text-to-video">Video (T2V)</option>
                <option value="automatic-speech-recognition">Přepis (Whisper)</option>
                <option value="text-to-speech">Hlas (TTS)</option>
                <option value="image-to-3d">3D generování</option>
              </select>
              <button
                type="button"
                disabled={hfBusy}
                onClick={() => void handleSearchHf()}
                className="rounded bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
              >
                {hfBusy ? 'Hledám...' : 'Vyhledat modely'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {hfResults.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 border border-zinc-800 bg-[#0F1217] p-3.5 text-xs"
                >
                  <div>
                    <div className="truncate font-semibold text-zinc-100">{item.id}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5 font-mono text-[10px]">
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                        Licence: {item.license}
                      </span>
                      {item.pipelineTag && (
                        <span className="rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-400">
                          {item.pipelineTag}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 font-mono text-[10px] text-zinc-500">
                      Stažení: {item.downloads.toLocaleString('cs-CZ')} · Likes: {item.likes}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-2">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline"
                    >
                      HuggingFace <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleSaveHfAsCustom(item)}
                      className="rounded bg-zinc-800 px-2.5 py-1 text-[11px] text-zinc-100 hover:bg-amber-500 hover:text-zinc-950"
                    >
                      + Do vlastních
                    </button>
                  </div>
                </div>
              ))}
              {hfResults.length === 0 && !hfBusy && (
                <div className="col-span-full border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
                  Zadejte dotaz a klikněte na „Vyhledat modely“ pro živé výsledky a kontrolu licencí přímo z HuggingFace.
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'docs3d' && (
          <div className="mx-auto max-w-6xl space-y-6">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
              {QUICK_OPEN_TOOLS.map((tool) => (
                <div
                  key={tool.id}
                  className="flex flex-col justify-between gap-3 border border-zinc-800 bg-[#0F1217] p-3.5 text-xs"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-zinc-100">{tool.title}</span>
                    </div>
                    <span className="mt-1 inline-block rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                      {tool.license}
                    </span>
                    <p className="mt-1.5 text-[11px] text-zinc-400">{tool.desc}</p>
                    <button
                      type="button"
                      onClick={() => copyText(tool.id, tool.cmd)}
                      className="mt-2 flex w-full items-center justify-between rounded bg-[#0B0D10] px-2 py-1.5 font-mono text-[10px] text-emerald-300 hover:bg-zinc-900"
                    >
                      <span className="truncate">{tool.cmd}</span>
                      {copiedId === tool.id ? (
                        <Check className="h-3 w-3 shrink-0" />
                      ) : (
                        <Copy className="h-3 w-3 shrink-0 text-zinc-500" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      selectModel(tool.modelId);
                      if (tool.targetMode !== 'tools') setMode(tool.targetMode);
                    }}
                    className="rounded border border-zinc-700 bg-zinc-900 py-1.5 text-[11px] font-medium text-zinc-200 hover:border-amber-500/60"
                  >
                    Aktivovat v studiu
                  </button>
                </div>
              ))}
            </div>

            {/* Browser-side převodník textu na Markdown */}
            <div className="grid grid-cols-1 gap-4 border border-zinc-800 bg-[#0F1217] p-4 lg:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
                  <FileText className="h-4 w-4 text-amber-400" />
                  Rychlý převodník do Markdown (v prohlížeči)
                </div>
                <textarea
                  rows={6}
                  value={rawDocText}
                  onChange={(e) => setRawDocText(e.target.value)}
                  className="w-full rounded border border-zinc-800 bg-[#0B0D10] p-2.5 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-emerald-300">Výstup Markdown</span>
                  <button
                    type="button"
                    onClick={() => copyText('md', markdownPreview)}
                    className="inline-flex items-center gap-1 text-[11px] text-amber-400 hover:underline"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedId === 'md' ? 'Zkopírováno' : 'Kopírovat'}
                  </button>
                </div>
                <pre className="h-[146px] overflow-auto rounded border border-zinc-800 bg-[#0B0D10] p-2.5 font-mono text-[11px] text-zinc-200">
                  {markdownPreview}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal: Přidat vlastní nástroj do Cloud SQL */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setAddOpen(false)}
        >
          <form
            onSubmit={(e) => void handleAddCustomTool(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3 border border-zinc-800 bg-[#0F1217] p-5 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
              <div className="flex items-center gap-1.5 font-semibold text-zinc-100">
                <HardDrive className="h-4 w-4 text-amber-400" />
                Přidat vlastní bezplatný nástroj / model
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="Název (např. Moje lokální Ollama Qwen 3)"
              className="w-full rounded border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-zinc-100"
            />
            <textarea
              rows={2}
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              placeholder="K čemu slouží..."
              className="w-full resize-none rounded border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-zinc-100"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={formOrigin}
                onChange={(e) => setFormOrigin(e.target.value as AiToolOrigin)}
                className="rounded border border-zinc-800 bg-[#0B0D10] px-2 py-2 text-zinc-100"
              >
                <option value="open_weight">Open-Weight</option>
                <option value="osint">OSINT</option>
                <option value="self_hosted">Vlastní server</option>
                <option value="browser">Prohlížeč</option>
                <option value="custom">Vlastní</option>
              </select>
              <select
                value={formRunMode}
                onChange={(e) => setFormRunMode(e.target.value as CustomAiToolDTO['runMode'])}
                className="rounded border border-zinc-800 bg-[#0B0D10] px-2 py-2 text-zinc-100"
              >
                <option value="local_ollama">Lokální Ollama</option>
                <option value="local_comfyui">Lokální ComfyUI</option>
                <option value="server_osint">Server OSINT</option>
                <option value="browser">Prohlížeč</option>
                <option value="custom_api">Vlastní URL / API</option>
              </select>
            </div>
            <input
              value={formLicense}
              onChange={(e) => setFormLicense(e.target.value)}
              placeholder="Licence (např. MIT, Apache-2.0)"
              className="w-full rounded border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-zinc-100"
            />
            <input
              value={formRepo}
              onChange={(e) => setFormRepo(e.target.value)}
              placeholder="HuggingFace / GitHub repo (volitelné)"
              className="w-full rounded border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-zinc-100"
            />
            <input
              value={formUrl}
              onChange={(e) => setFormUrl(e.target.value)}
              placeholder="https://... odkaz nebo endpoint (volitelné)"
              className="w-full rounded border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-zinc-100"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded border border-zinc-700 px-3 py-1.5 text-zinc-300"
              >
                Zrušit
              </button>
              <button
                type="submit"
                className="rounded bg-amber-500 px-4 py-1.5 font-semibold text-zinc-950 hover:bg-amber-400"
              >
                Uložit do databáze
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import {
  Brush,
  Columns2,
  Eraser,
  Maximize2,
  PenTool,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { getModelById, getModelsByCategories } from '../../config/models.registry.ts';
import { SHOWCASE_MEDIA } from '../../config/showcase.data.ts';
import { useSuperStudioStore } from '../../stores/useSuperStudioStore.ts';
import { CompareSlider } from '../shared/CompareSlider.tsx';
import { JobProgressOverlay } from '../shared/JobProgressOverlay.tsx';

type CanvasTool = 'inpaint' | 'sketch' | 'erase';

export function CreativeCanvasStudio() {
  const activeModelId = useSuperStudioStore((s) => s.activeModelId);
  const selectModel = useSuperStudioStore((s) => s.selectModel);
  const prompt = useSuperStudioStore((s) => s.prompt);
  const setPrompt = useSuperStudioStore((s) => s.setPrompt);
  const enhancePrompt = useSuperStudioStore((s) => s.enhancePrompt);
  const enhancingPrompt = useSuperStudioStore((s) => s.enhancingPrompt);
  const submitGeneration = useSuperStudioStore((s) => s.submitGeneration);
  const generating = useSuperStudioStore((s) => s.generating);
  const jobs = useSuperStudioStore((s) => s.jobs);
  const activeJobId = useSuperStudioStore((s) => s.activeJobId);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<CanvasTool>('inpaint');
  const [brushSize, setBrushSize] = useState(28);
  const [outpaintMargin, setOutpaintMargin] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [baseImageUrl, setBaseImageUrl] = useState(SHOWCASE_MEDIA.watch);

  const canvasModels = getModelsByCategories(['t2i', 'inpaint', 'upscale']);
  const model = getModelById(activeModelId) ?? canvasModels[0];
  const activeJob = jobs.find((j) => j.id === activeJobId) ?? null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, [baseImageUrl]);

  const drawStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(x, y, brushSize / 2, 0, Math.PI * 2);

    if (tool === 'erase') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,1)';
      ctx.fill();
    } else if (tool === 'inpaint') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(245, 158, 11, 0.42)';
      ctx.fill();
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(244, 244, 245, 0.9)';
      ctx.fill();
    }
  };

  const clearMask = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  return (
    <div className="grid flex-1 grid-cols-1 lg:grid-cols-12 lg:overflow-hidden">
      <aside className="flex flex-col gap-5 overflow-y-auto border-b border-zinc-800/80 bg-[#0F1217] p-5 lg:col-span-3 lg:border-b-0 lg:border-r">
        <div className="space-y-2">
          <label className="text-xs font-semibold text-zinc-200">Obrazový model</label>
          <select
            value={model.id}
            onChange={(e) => selectModel(e.target.value)}
            className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
          >
            {canvasModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} (Zdarma)
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-semibold text-zinc-200">Nástroje plátna</span>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'inpaint', label: 'Maska', Icon: Brush },
                { id: 'sketch', label: 'Nárys', Icon: PenTool },
                { id: 'erase', label: 'Guma', Icon: Eraser },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTool(id)}
                className={`flex flex-col items-center gap-1 rounded-md py-2 text-xs transition-colors ${
                  tool === id
                    ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/60'
                    : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
          <label className="block space-y-1 pt-2">
            <div className="flex justify-between text-xs">
              <span className="text-zinc-400">Velikost štětce</span>
              <span className="font-mono tabular-nums text-zinc-200">{brushSize}px</span>
            </div>
            <input
              type="range"
              min={8}
              max={96}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="h-1 w-full cursor-pointer appearance-none rounded bg-zinc-800 accent-amber-500"
            />
          </label>
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setOutpaintMargin((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                outpaintMargin
                  ? 'bg-zinc-200 text-zinc-950 font-medium'
                  : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Outpaint okraj
            </button>
            <button
              type="button"
              onClick={clearMask}
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Smazat
            </button>
          </div>
        </div>

        <div className="space-y-2 border-t border-zinc-800/80 pt-4">
          <span className="text-xs font-semibold text-zinc-200">Post-processing</span>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={generating}
              onClick={() =>
                void submitGeneration({
                  mode: 'canvas',
                  modelId: 'supir-upscale-4k',
                  prompt: `${prompt} — 4K obnova detailů`,
                })
              }
              className="flex items-center justify-between rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 transition-colors hover:border-zinc-500"
            >
              <span>SUPIR 4K Upscale</span>
              <span className="text-amber-400">Zdarma</span>
            </button>
            <button
              type="button"
              disabled={generating}
              onClick={() =>
                void submitGeneration({
                  mode: 'canvas',
                  modelId: 'codeformer-face',
                  prompt: `${prompt} — CodeFormer obnova tváře`,
                })
              }
              className="flex items-center justify-between rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 transition-colors hover:border-zinc-500"
            >
              <span>CodeFormer obnova tváře</span>
              <span className="text-amber-400">Zdarma</span>
            </button>
          </div>
        </div>

        <div className="space-y-2 border-t border-zinc-800/80 pt-4">
          <span className="text-xs font-semibold text-zinc-200">Výchozí předlohy</span>
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: 'Hodinky makro', url: SHOWCASE_MEDIA.watch },
              { label: 'Atrium 4K', url: SHOWCASE_MEDIA.atrium },
            ].map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setBaseImageUrl(s.url)}
                className={`overflow-hidden border text-left transition-colors ${
                  baseImageUrl === s.url ? 'border-amber-500' : 'border-zinc-800'
                }`}
              >
                <img
                  src={s.url}
                  alt={s.label}
                  referrerPolicy="no-referrer"
                  className="aspect-[4/3] w-full object-cover"
                />
                <div className="truncate px-1.5 py-1 text-[11px] text-zinc-300">{s.label}</div>
              </button>
            ))}
          </div>
        </div>
      </aside>

      <section className="flex min-w-0 flex-col bg-[#0B0D10] lg:col-span-9">
        <div className="flex flex-1 flex-col items-center justify-center p-5">
          <div
            className={`relative aspect-[4/3] w-full max-w-3xl overflow-hidden border border-zinc-800 bg-zinc-950 transition-all ${
              outpaintMargin
                ? 'p-8 bg-[repeating-linear-gradient(45deg,#111419,#111419_10px,#0B0D10_10px,#0B0D10_20px)]'
                : ''
            }`}
          >
            <div className="relative h-full w-full overflow-hidden">
              {showCompare ? (
                <CompareSlider
                  beforeUrl={baseImageUrl}
                  afterUrl={SHOWCASE_MEDIA.atrium}
                  beforeLabel="Původní plátno"
                  afterLabel="Upscale 4K"
                />
              ) : (
                <>
                  <img
                    src={baseImageUrl}
                    alt="Interaktivní plátno"
                    referrerPolicy="no-referrer"
                    className="pointer-events-none h-full w-full select-none object-cover"
                  />
                  <canvas
                    ref={canvasRef}
                    width={1024}
                    height={768}
                    onPointerDown={(e) => {
                      setIsDrawing(true);
                      e.currentTarget.setPointerCapture(e.pointerId);
                      drawStroke(e);
                    }}
                    onPointerMove={(e) => {
                      if (!isDrawing) return;
                      drawStroke(e);
                    }}
                    onPointerUp={() => setIsDrawing(false)}
                    className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
                  />
                </>
              )}
              <JobProgressOverlay job={activeJob} />
            </div>
          </div>

          <div className="mt-3 flex w-full max-w-3xl items-center justify-between text-xs text-zinc-400">
            <span>
              Vyznačte oblast pro inpainting, rozšiřte plátno pomocí Outpaint nebo spusťte 4K obnovu.
            </span>
            <button
              type="button"
              onClick={() => setShowCompare((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-zinc-300 hover:bg-zinc-900"
            >
              <Columns2 className="h-3.5 w-3.5" />
              {showCompare ? 'Zpět na plátno' : 'Porovnání A/B'}
            </button>
          </div>
        </div>

        <div className="border-t border-zinc-800/80 bg-[#0F1217] p-4">
          <div className="mx-auto flex max-w-3xl flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Popište úpravu maskované oblasti nebo skicu..."
              className="flex-1 rounded-md border border-zinc-800 bg-[#0B0D10] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={enhancingPrompt}
              onClick={() => void enhancePrompt('Commercial Studio')}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500"
            >
              <Wand2 className="h-3.5 w-3.5 text-amber-400" />
              Vylepšit
            </button>
            <button
              type="button"
              disabled={generating}
              onClick={() => void submitGeneration({ mode: 'canvas' })}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-amber-500 px-5 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              Vykreslit
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

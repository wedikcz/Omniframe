import { useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { useSuperStudioStore } from '../../stores/useSuperStudioStore.ts';

export function LoraTrainingLab() {
  const loras = useSuperStudioStore((s) => s.loras);
  const startLoraTraining = useSuperStudioStore((s) => s.startLoraTraining);

  const [name, setName] = useState('Pobřežní filmový vzhled');
  const [triggerWord, setTriggerWord] = useState('cstfilm');
  const [baseModel, setBaseModel] = useState('flux-1-dev');
  const [steps, setSteps] = useState(1200);
  const [learningRate, setLearningRate] = useState(0.0001);
  const [networkDim, setNetworkDim] = useState(16);
  const [files, setFiles] = useState<string[]>([]);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    setFiles(Array.from(fileList).slice(0, 20).map((f) => f.name));
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-8 p-6 lg:grid-cols-12">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void startLoraTraining({
            name,
            triggerWord,
            baseModel,
            datasetCount: Math.max(10, files.length || 12),
            steps,
            learningRate,
            networkDim,
          });
        }}
        className="space-y-5 border border-zinc-800 bg-[#101318] p-6 lg:col-span-5"
      >
        <div>
          <h2 className="font-display text-lg font-semibold text-zinc-100">
            Trénink vlastní LoRA
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Připravte 10–20 referenčních snímků pro headless trénink (AI-Toolkit / Kohya_ss).
          </p>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-zinc-700 bg-[#0B0D10] px-4 py-7 text-center transition-colors hover:border-amber-500/70">
          <UploadCloud className="h-6 w-6 text-zinc-400" />
          <span className="mt-2 text-xs font-medium text-zinc-200">
            {files.length > 0
              ? `Připraveno ${files.length} snímků datasetu`
              : 'Přetáhněte 10–20 PNG nebo JPG obrázků'}
          </span>
          <span className="mt-1 text-[11px] text-zinc-500">
            Automatické titulkování proběhne na workeru před tréninkem
          </span>
          <input
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1 text-xs">
            <span className="text-zinc-400">Název adaptéru</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-zinc-400">Trigger slovo</span>
            <input
              type="text"
              required
              value={triggerWord}
              onChange={(e) => setTriggerWord(e.target.value)}
              className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 font-mono text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="text-zinc-400">Základní architektura</span>
          <select
            value={baseModel}
            onChange={(e) => setBaseModel(e.target.value)}
            className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
          >
            <option value="flux-1-dev">FLUX.1 [dev]</option>
            <option value="wan-2.2-i2v">Wan 2.2 Cinema I2V</option>
            <option value="sdxl-inpaint">SDXL Base</option>
            <option value="illustrious-pony">Illustrious / Pony XL</option>
          </select>
        </label>

        <div className="grid grid-cols-3 gap-3">
          <label className="space-y-1 text-xs">
            <span className="text-zinc-400">Kroky</span>
            <input
              type="number"
              min={200}
              max={5000}
              step={100}
              value={steps}
              onChange={(e) => setSteps(Number(e.target.value))}
              className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-2.5 py-2 font-mono text-xs tabular-nums text-zinc-100"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-zinc-400">Rank (Dim)</span>
            <select
              value={networkDim}
              onChange={(e) => setNetworkDim(Number(e.target.value))}
              className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-2.5 py-2 font-mono text-xs tabular-nums text-zinc-100"
            >
              {[8, 16, 32, 64].map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-zinc-400">Learn rate</span>
            <input
              type="number"
              step={0.00005}
              value={learningRate}
              onChange={(e) => setLearningRate(Number(e.target.value))}
              className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-2.5 py-2 font-mono text-xs tabular-nums text-zinc-100"
            />
          </label>
        </div>

        <button
          type="submit"
          className="w-full rounded-md bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
        >
          Spustit trénink LoRA
        </button>
      </form>

      <section className="flex flex-col border border-zinc-800 bg-[#101318] lg:col-span-7">
        <div className="border-b border-zinc-800 px-6 py-4">
          <h3 className="text-sm font-semibold text-zinc-100">Knihovna vlastních LoRA</h3>
          <p className="mt-0.5 text-xs text-zinc-400">
            Dokončené váhy jsou ihned dostupné ve výběru v režimech Kino a Plátno.
          </p>
        </div>

        {loras.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
            <p className="text-sm text-zinc-300">Zatím nemáte žádné natrénované LoRA adaptéry.</p>
            <p className="mt-1 text-xs text-zinc-500">
              Nastavte trigger slovo vlevo a spusťte první trénink stylu nebo postavy.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/80">
            {loras.map((lora) => (
              <div key={lora.id} className="flex items-center justify-between gap-4 px-6 py-4">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-zinc-100">{lora.name}</div>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    <span className="font-mono text-zinc-300">{lora.triggerWord}</span>
                    <span className="mx-1.5 text-zinc-700">·</span>
                    <span>{lora.baseModel}</span>
                    <span className="mx-1.5 text-zinc-700">·</span>
                    <span className="font-mono tabular-nums">{lora.steps} kroků</span>
                    <span className="mx-1.5 text-zinc-700">·</span>
                    <span className="font-mono tabular-nums">{lora.datasetCount} snímků</span>
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-mono text-xs tabular-nums text-amber-400">
                    {lora.status === 'completed' ? 'Připraveno' : `${lora.progress}%`}
                  </div>
                  <div className="mt-1.5 h-1 w-24 overflow-hidden bg-zinc-800">
                    <div
                      className="h-full bg-amber-500 transition-[width] duration-300"
                      style={{ width: `${lora.progress}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

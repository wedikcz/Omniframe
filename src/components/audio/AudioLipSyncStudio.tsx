import { useState } from 'react';
import { Mic, Music, Play, Upload, Volume2 } from 'lucide-react';
import { getModelById, getModelsByCategories } from '../../config/models.registry.ts';
import { SHOWCASE_MEDIA } from '../../config/showcase.data.ts';
import { useSuperStudioStore } from '../../stores/useSuperStudioStore.ts';
import { SafeMedia } from '../shared/SafeMedia.tsx';

const EMOTION_TAGS = [
  { id: 'neutral', label: 'neutrální' },
  { id: 'warm', label: 'vřelý' },
  { id: 'dramatic', label: 'dramatický' },
  { id: 'whisper', label: 'šepot' },
  { id: 'excited', label: 'energický' },
] as const;

export function AudioLipSyncStudio() {
  const activeModelId = useSuperStudioStore((s) => s.activeModelId);
  const selectModel = useSuperStudioStore((s) => s.selectModel);
  const submitGeneration = useSuperStudioStore((s) => s.submitGeneration);
  const generating = useSuperStudioStore((s) => s.generating);

  const [scriptText, setScriptText] = useState(
    'Pobřeží se vyjasní těsně před půlnocí, když se mlha konečně zvedne nad útesy.'
  );
  const [emotion, setEmotion] = useState<string>('warm');
  const [speed, setSpeed] = useState(1.0);
  const [sfxPrompt, setSfxPrompt] = useState(
    'Jemný šum oceánu na mokrých útesech, vzdálený motor kupé a noční vítr.'
  );
  const [voiceRefName, setVoiceRefName] = useState<string | null>(null);
  const [videoRefName, setVideoRefName] = useState<string | null>(null);
  const [activeTrack, setActiveTrack] = useState<'voice' | 'sfx' | 'lipsync'>('voice');
  const [playingDemo, setPlayingDemo] = useState(false);

  const audioModels = getModelsByCategories(['tts', 'sfx', 'lipsync']);
  const model = getModelById(activeModelId) ?? audioModels[0];

  const previewTone = () => {
    setPlayingDemo(true);
    try {
      const ctx = new window.AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(165, ctx.currentTime + 0.55);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.65);
    } catch {
      // Ignorovat omezení AudioContext
    }
    setTimeout(() => setPlayingDemo(false), 700);
  };

  return (
    <div className="grid flex-1 grid-cols-1 lg:grid-cols-12 lg:overflow-hidden">
      <aside className="flex flex-col gap-5 overflow-y-auto border-b border-zinc-800/80 bg-[#0F1217] p-5 lg:col-span-4 lg:border-b-0 lg:border-r">
        <div className="flex gap-1 rounded-md bg-zinc-900 p-1">
          {(
            [
              { id: 'voice', label: 'Klon hlasu', Icon: Mic },
              { id: 'sfx', label: 'SFX a hudba', Icon: Music },
              { id: 'lipsync', label: 'Lip-Sync', Icon: Volume2 },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTrack(id);
                if (id === 'voice') selectModel('f5-tts');
                if (id === 'sfx') selectModel('mmaudio-sfx');
                if (id === 'lipsync') selectModel('latentsync-musetalk');
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded px-2 py-1.5 text-xs font-medium transition-colors ${
                activeTrack === id
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          <label className="text-xs font-semibold text-zinc-200">Audio model</label>
          <select
            value={model.id}
            onChange={(e) => selectModel(e.target.value)}
            className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
          >
            {audioModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} (Zdarma)
              </option>
            ))}
          </select>
        </div>

        {activeTrack !== 'sfx' ? (
          <>
            <div className="space-y-2">
              <label className="text-xs font-semibold text-zinc-200">Mluvený text</label>
              <textarea
                rows={4}
                value={scriptText}
                onChange={(e) => setScriptText(e.target.value)}
                className="w-full resize-none rounded-md border border-zinc-800 bg-[#0B0D10] p-3 text-sm leading-relaxed text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-zinc-200">Emoce přednesu</span>
              <div className="flex flex-wrap gap-1.5">
                {EMOTION_TAGS.map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => setEmotion(tag.id)}
                    className={`rounded-md px-2.5 py-1 text-xs capitalize transition-colors ${
                      emotion === tag.id
                        ? 'bg-amber-500 text-zinc-950 font-semibold'
                        : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                    }`}
                  >
                    {tag.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-400">Rychlost řeči</span>
                <span className="font-mono tabular-nums text-zinc-200">{speed.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.5}
                step={0.05}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="h-1 w-full cursor-pointer appearance-none rounded bg-zinc-800 accent-amber-500"
              />
            </label>
          </>
        ) : (
          <div className="space-y-2">
            <label className="text-xs font-semibold text-zinc-200">Popis SFX / hudby</label>
            <textarea
              rows={4}
              value={sfxPrompt}
              onChange={(e) => setSfxPrompt(e.target.value)}
              className="w-full resize-none rounded-md border border-zinc-800 bg-[#0B0D10] p-3 text-sm leading-relaxed text-zinc-100 focus:border-amber-500 focus:outline-none"
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <label className="flex cursor-pointer flex-col items-center rounded-md border border-dashed border-zinc-700 bg-zinc-900/40 px-2 py-3 text-center hover:border-zinc-500">
            <Upload className="h-4 w-4 text-zinc-400" />
            <span className="mt-1.5 w-full truncate text-xs text-zinc-300">
              {voiceRefName || 'Vzorek hlasu'}
            </span>
            <input
              type="file"
              accept="audio/*"
              className="sr-only"
              onChange={(e) => setVoiceRefName(e.target.files?.[0]?.name || null)}
            />
          </label>
          <label className="flex cursor-pointer flex-col items-center rounded-md border border-dashed border-zinc-700 bg-zinc-900/40 px-2 py-3 text-center hover:border-zinc-500">
            <Upload className="h-4 w-4 text-zinc-400" />
            <span className="mt-1.5 w-full truncate text-xs text-zinc-300">
              {videoRefName || 'Cílové video'}
            </span>
            <input
              type="file"
              accept="video/*"
              className="sr-only"
              onChange={(e) => setVideoRefName(e.target.files?.[0]?.name || null)}
            />
          </label>
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={() =>
            void submitGeneration({
              mode: 'audio',
              prompt: activeTrack === 'sfx' ? sfxPrompt : `[${emotion}] ${scriptText}`,
            })
          }
          className="inline-flex items-center justify-center gap-2 rounded-md bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
        >
          <Play className="h-4 w-4 fill-current" />
          Syntetizovat zdarma
        </button>
      </aside>

      <section className="flex min-w-0 flex-col justify-between bg-[#0B0D10] p-6 lg:col-span-8">
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-5">
          <div className="aspect-[3/4] max-h-[380px] overflow-hidden border border-zinc-800 bg-zinc-950">
            <SafeMedia src={SHOWCASE_MEDIA.portrait} alt="Náhled lip-sync studia" />
          </div>
          <div className="flex w-full items-center justify-between border border-zinc-800 bg-[#12151B] px-4 py-3">
            <div className="text-xs text-zinc-400">
              <span className="font-medium text-zinc-100">{model.shortName}</span>
              <span className="mx-1.5 text-zinc-700">·</span>
              <span>{EMOTION_TAGS.find((t) => t.id === emotion)?.label || emotion}</span>
              <span className="mx-1.5 text-zinc-700">·</span>
              <span className="font-mono tabular-nums">{speed.toFixed(2)}×</span>
            </div>
            <button
              type="button"
              onClick={previewTone}
              className="rounded-md border border-zinc-700 px-3 py-1 text-xs font-medium text-zinc-200 hover:border-zinc-500"
            >
              {playingDemo ? 'Přehrávám...' : 'Přehrát signál'}
            </button>
          </div>
        </div>

        <div className="mt-6 space-y-2 border-t border-zinc-800/80 pt-4">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Synchronizovaná časová osa zvuku a lip-sync</span>
            <span className="font-mono tabular-nums">00:00.00 — 00:06.00</span>
          </div>
          {(
            [
              { label: 'Hlas (F5-TTS)', width: 'w-[78%]', tone: 'bg-amber-500/75' },
              { label: 'Ruchy (MMAudio)', width: 'w-[94%]', tone: 'bg-zinc-600/80' },
              { label: 'Lip-Sync křivka', width: 'w-[74%]', tone: 'bg-zinc-400/70' },
            ] as const
          ).map((track) => (
            <div key={track.label} className="grid grid-cols-12 items-center gap-3">
              <span className="col-span-3 truncate text-xs text-zinc-400">{track.label}</span>
              <div className="col-span-9 flex h-7 items-center bg-zinc-900/90 px-2">
                <div className={`h-3.5 rounded-sm ${track.width} ${track.tone}`} />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowUp, Loader2, RotateCcw } from 'lucide-react';
import { useStudioStore } from '../stores/useStudioStore';
import type { AspectRatio, TargetFps } from '../lib/studioLogic';

const STARTER_BRIEFS = [
  {
    label: 'Solar Catamaran',
    prompt:
      'A sleek solar-powered catamaran gliding through misty Norwegian fjords at sunrise, FPV drone flyby over water spray, and calm captain narration about clean ocean range.',
  },
  {
    label: 'Cyberpunk Alley',
    prompt:
      'Rain-soaked Tokyo night market with neon reflections on wet asphalt, rapid gimbal chase through steam vents, and street chef dialogue over sizzling ramen.',
  },
  {
    label: 'Alpine Watchmaking',
    prompt:
      'Macro cinematic showcase of a mechanical tourbillon watch assembled in a sunlit Swiss studio, smooth orbital macro motion and crisp horologist voiceover.',
  },
];

export function DirectorChat() {
  const {
    messages,
    aspectRatio,
    targetFps,
    productionAssets,
    isGeneratingScript,
    directorError,
    setAspectRatio,
    setTargetFps,
    submitDirectorPrompt,
    resetProject,
  } = useStudioStore();

  const [draft, setDraft] = useState('');

  async function handleSubmit(e?: FormEvent) {
    if (e) e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isGeneratingScript) return;
    setDraft('');
    await submitDirectorPrompt(cleaned);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSubmit();
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#0E1116]">
      <div className="flex items-center justify-between border-b border-zinc-800/80 px-5 py-3.5 shrink-0">
        <div>
          <h2 className="font-display text-sm font-semibold text-zinc-100">
            AI Film Director
          </h2>
          <p className="text-xs text-zinc-400">
            {aspectRatio} · {targetFps} fps · OmniEngine router
          </p>
        </div>

        <button
          type="button"
          onClick={resetProject}
          aria-label="Reset studio project"
          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-300 whitespace-nowrap shrink-0 transition-colors hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          New Cut
        </button>
      </div>

      <div
        className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5"
        aria-live="polite"
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-lg p-3.5 text-sm leading-relaxed ${
              msg.role === 'user'
                ? 'ml-6 border border-zinc-700/70 bg-zinc-800/75 text-zinc-100'
                : msg.role === 'director'
                  ? 'mr-4 border border-zinc-800 bg-[#141921] text-zinc-200'
                  : 'border border-zinc-800/60 bg-[#0B0D10] font-mono text-xs text-zinc-400'
            }`}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-zinc-400">
              <span className="font-medium text-zinc-300">
                {msg.role === 'user'
                  ? 'Creative Brief'
                  : msg.role === 'director'
                    ? 'AI Director'
                    : 'Execution Log'}
              </span>
              {msg.providerLabel && (
                <span className="font-mono text-[11px] text-zinc-500">
                  {msg.providerLabel}
                </span>
              )}
            </div>
            <p>{msg.content}</p>
          </div>
        ))}

        {isGeneratingScript && (
          <div className="mr-4 flex items-center gap-2.5 rounded-lg border border-zinc-800 bg-[#141921] p-3.5 text-xs text-zinc-300">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-400" aria-hidden="true" />
            <span>Decomposing scenes and routing OmniEngine pipelines...</span>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-zinc-800/80 p-4 space-y-3 bg-[#0B0D10]">
        <div className="flex flex-wrap items-center gap-1.5">
          {STARTER_BRIEFS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={isGeneratingScript}
              onClick={() => void submitDirectorPrompt(preset.prompt)}
              className="rounded-md border border-zinc-800 bg-zinc-900/90 px-2.5 py-1 text-xs font-medium text-zinc-300 whitespace-nowrap shrink-0 transition-colors hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-50"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {productionAssets.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-zinc-500">Bible tags:</span>
            {productionAssets.map((asset) => (
              <button
                key={asset.id}
                type="button"
                onClick={() =>
                  setDraft((prev) =>
                    prev.includes(asset.tag)
                      ? prev
                      : `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${asset.tag} `
                  )
                }
                className="rounded border border-zinc-800 bg-[#12161B] px-2 py-0.5 font-mono text-[11px] text-emerald-400 hover:border-emerald-500/50"
              >
                {asset.tag}
              </button>
            ))}
          </div>
        )}

        {directorError && (
          <div
            role="alert"
            className="rounded-md border border-red-900/80 bg-red-950/40 px-3 py-2 text-xs text-red-200"
          >
            {directorError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-md bg-zinc-900 p-0.5 border border-zinc-800">
              {(['16:9', '9:16', '1:1'] as AspectRatio[]).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setAspectRatio(ratio)}
                  className={`rounded px-2.5 py-1 font-mono text-xs whitespace-nowrap shrink-0 transition-colors ${
                    aspectRatio === ratio
                      ? 'bg-emerald-500 text-zinc-950 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-md bg-zinc-900 p-0.5 border border-zinc-800">
              {([24, 30] as TargetFps[]).map((fps) => (
                <button
                  key={fps}
                  type="button"
                  onClick={() => setTargetFps(fps)}
                  className={`rounded px-2.5 py-1 font-mono text-xs whitespace-nowrap shrink-0 transition-colors ${
                    targetFps === fps
                      ? 'bg-zinc-700 text-zinc-100 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {fps} fps
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-end gap-2">
            <label htmlFor="director-prompt-input" className="sr-only">
              Video production brief
            </label>
            <textarea
              id="director-prompt-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Describe your video concept, camera style, and dialogue..."
              rows={3}
              className="flex-1 resize-none rounded-lg border border-zinc-800 bg-[#12161B] p-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isGeneratingScript || draft.trim().length < 4}
              aria-label="Generate storyboard script"
              className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-xs font-semibold text-zinc-950 whitespace-nowrap shrink-0 transition-colors hover:bg-emerald-400 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              {isGeneratingScript ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              )}
              Direct
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

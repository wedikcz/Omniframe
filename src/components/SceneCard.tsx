import { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Link2,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  CAMERA_MOVEMENTS,
  FILM_LUTS,
  SHOT_TYPES,
  VIDEO_MODELS,
  buildOmniEnginePayload,
  extractMentionedAssets,
  type AspectRatio,
  type CameraMovementType,
  type DawConfig,
  type FilmLutPreset,
  type MasteringTier,
  type ProductionAsset,
  type ShotType,
  type StoryboardScene,
  type TargetFps,
  type VideoModelId,
} from '../lib/studioLogic';

interface SceneCardProps {
  scene: StoryboardScene;
  canEdit: boolean;
  canDelete: boolean;
  aspectRatio: AspectRatio;
  targetFps: TargetFps;
  productionAssets: ProductionAsset[];
  daw: DawConfig;
  masteringTier: MasteringTier;
  qualityGuard: boolean;
  onUpdate: (patch: Partial<StoryboardScene>) => void;
  onDelete: () => void;
}

export function SceneCard({
  scene,
  canEdit,
  canDelete,
  aspectRatio,
  targetFps,
  productionAssets,
  daw,
  masteringTier,
  qualityGuard,
  onUpdate,
  onDelete,
}: SceneCardProps) {
  const [showPayload, setShowPayload] = useState(false);
  const spec = VIDEO_MODELS[scene.modelId];
  const matchedAssets = extractMentionedAssets(scene.visualPrompt, productionAssets);

  const payloadPreview = showPayload
    ? JSON.stringify(
        buildOmniEnginePayload({
          scene,
          aspectRatio,
          targetFps,
          assets: productionAssets,
          daw,
          masteringTier,
          qualityGuard,
        }),
        null,
        2
      )
    : '';

  return (
    <article className="rounded-xl border border-zinc-800/90 bg-[#12161B] p-4 space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="font-mono text-xs font-semibold text-zinc-400 tabular-nums shrink-0">
            0{scene.sceneIndex + 1}
          </span>
          {canEdit ? (
            <input
              type="text"
              aria-label={`Scene ${scene.sceneIndex + 1} title`}
              value={scene.title}
              onChange={(e) => onUpdate({ title: e.target.value })}
              className="w-full max-w-sm rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold text-zinc-100 hover:border-zinc-800 focus:border-emerald-500 focus:bg-[#0B0D10] focus:outline-none"
            />
          ) : (
            <h3 className="truncate text-sm font-semibold text-zinc-100">
              {scene.title}
            </h3>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {scene.initImageDataUrl && (
            <span className="inline-flex items-center gap-1 text-xs font-mono text-sky-400">
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              Init Frame Linked
            </span>
          )}
          <span className="font-mono text-xs text-zinc-400 tabular-nums">
            {scene.durationSec}s · {scene.creditCost} cr
          </span>
          {canEdit && canDelete && (
            <button
              type="button"
              onClick={onDelete}
              aria-label={`Remove scene ${scene.sceneIndex + 1}`}
              className="rounded p-1 text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Model Selector & Duration */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-zinc-800/70 py-2.5">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label={`Model for scene ${scene.sceneIndex + 1}`}
        >
          {(Object.keys(VIDEO_MODELS) as VideoModelId[]).map((modelKey) => {
            const m = VIDEO_MODELS[modelKey];
            const selected = scene.modelId === modelKey;
            return (
              <button
                key={modelKey}
                type="button"
                disabled={!canEdit}
                onClick={() => onUpdate({ modelId: modelKey })}
                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  selected
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/50'
                    : 'border border-zinc-800 bg-[#0B0D10] text-zinc-400 hover:text-zinc-200 disabled:opacity-60'
                }`}
              >
                {m.name} · {m.creditsPerSecond} cr/s
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor={`duration-${scene.id}`}
            className="text-xs text-zinc-400 whitespace-nowrap"
          >
            Duration (s)
          </label>
          <input
            id={`duration-${scene.id}`}
            type="number"
            min={2}
            max={spec.maxDurationSec}
            disabled={!canEdit}
            value={scene.durationSec}
            onChange={(e) => {
              const val = Math.max(
                2,
                Math.min(spec.maxDurationSec, Number(e.target.value) || 2)
              );
              onUpdate({ durationSec: val });
            }}
            className="w-16 rounded-md border border-zinc-800 bg-[#0B0D10] px-2 py-1 text-right font-mono text-xs text-zinc-100 tabular-nums focus:border-emerald-500 focus:outline-none disabled:opacity-60"
          />
        </div>
      </div>

      {/* 3D Camera & Lens Director Controls */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div>
          <label
            htmlFor={`shot-${scene.id}`}
            className="mb-1 flex items-center gap-1.5 text-xs font-medium text-zinc-400"
          >
            <Camera className="h-3 w-3 text-zinc-500" aria-hidden="true" />
            <span>Shot Type</span>
          </label>
          <select
            id={`shot-${scene.id}`}
            disabled={!canEdit}
            value={scene.shotType}
            onChange={(e) => onUpdate({ shotType: e.target.value as ShotType })}
            className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none disabled:opacity-75"
          >
            {SHOT_TYPES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={`move-${scene.id}`}
            className="mb-1 block text-xs font-medium text-zinc-400"
          >
            Camera Movement
          </label>
          <select
            id={`move-${scene.id}`}
            disabled={!canEdit}
            value={scene.cameraMovement}
            onChange={(e) =>
              onUpdate({ cameraMovement: e.target.value as CameraMovementType })
            }
            className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none disabled:opacity-75"
          >
            {CAMERA_MOVEMENTS.map((mv) => (
              <option key={mv} value={mv}>
                {mv}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={`lut-${scene.id}`}
            className="mb-1 block text-xs font-medium text-zinc-400"
          >
            Film LUT Grade
          </label>
          <select
            id={`lut-${scene.id}`}
            disabled={!canEdit}
            value={scene.filmLut}
            onChange={(e) => onUpdate({ filmLut: e.target.value as FilmLutPreset })}
            className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none disabled:opacity-75"
          >
            {FILM_LUTS.map((lut) => (
              <option key={lut} value={lut}>
                {lut}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Visual Prompt + @Mention Bible Linking */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor={`prompt-${scene.id}`}
            className="text-xs font-medium text-zinc-400"
          >
            Visual Prompt
          </label>
          {canEdit && productionAssets.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-zinc-500">Insert asset:</span>
              {productionAssets.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() =>
                    onUpdate({
                      visualPrompt: scene.visualPrompt.includes(a.tag)
                        ? scene.visualPrompt
                        : `${scene.visualPrompt} ${a.tag}`,
                    })
                  }
                  className="font-mono text-emerald-400 hover:text-emerald-300"
                >
                  {a.tag}
                </button>
              ))}
            </div>
          )}
        </div>
        <textarea
          id={`prompt-${scene.id}`}
          disabled={!canEdit}
          rows={2}
          value={scene.visualPrompt}
          onChange={(e) => onUpdate({ visualPrompt: e.target.value })}
          className="w-full resize-y rounded-lg border border-zinc-800 bg-[#0B0D10] p-2.5 text-xs leading-relaxed text-zinc-200 focus:border-emerald-500 focus:outline-none disabled:opacity-75"
        />
        {matchedAssets.length > 0 && (
          <div className="text-xs text-zinc-400">
            <span>Production Bible Linked: </span>
            <span className="font-mono text-emerald-400">
              {matchedAssets.map((a) => a.tag).join(' · ')}
            </span>
          </div>
        )}
      </div>

      {/* Audio / Dialogue / SFX */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div>
          <label
            htmlFor={`audio-${scene.id}`}
            className="mb-1 flex items-center gap-1.5 text-xs font-medium text-zinc-400"
          >
            <Volume2 className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
            <span>
              {spec.supportsNativeAudio
                ? 'AI Voiceover / Lip-Sync Line'
                : 'Voiceover Track (Track 2)'}
            </span>
          </label>
          <input
            id={`audio-${scene.id}`}
            type="text"
            disabled={!canEdit}
            placeholder="Optional dialogue or voiceover..."
            value={scene.dialogueText ?? ''}
            onChange={(e) => onUpdate({ dialogueText: e.target.value || null })}
            className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none disabled:opacity-75"
          />
        </div>

        <div>
          <label
            htmlFor={`sfx-${scene.id}`}
            className="mb-1 block text-xs font-medium text-zinc-400"
          >
            Synced SFX Cue (Track 3)
          </label>
          <input
            id={`sfx-${scene.id}`}
            type="text"
            disabled={!canEdit}
            placeholder="Foley, ambient wind, impacts..."
            value={scene.sfxCue ?? scene.audioPrompt ?? ''}
            onChange={(e) => onUpdate({ sfxCue: e.target.value || null })}
            className="w-full rounded-md border border-zinc-800 bg-[#0B0D10] px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none disabled:opacity-75"
          />
        </div>
      </div>

      {/* Routing Reason & OmniEngine Payload Inspector */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-zinc-400">
        <span className="truncate">{scene.routingReason}</span>
        <button
          type="button"
          onClick={() => setShowPayload((v) => !v)}
          aria-expanded={showPayload}
          className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-400 hover:text-zinc-200 whitespace-nowrap shrink-0"
        >
          <span>OmniEngine Payload</span>
          {showPayload ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {showPayload && (
        <pre className="max-h-56 overflow-auto rounded-lg border border-zinc-800 bg-[#0B0D10] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
          {payloadPreview}
        </pre>
      )}
    </article>
  );
}

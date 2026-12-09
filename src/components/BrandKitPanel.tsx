import type { ChangeEvent } from 'react';
import { Upload, X } from 'lucide-react';
import {
  createSampleBrandLogoDataUrl,
  type OutroFontStyle,
  type WatermarkPosition,
} from '../lib/studioLogic';
import { useStudioStore } from '../stores/useStudioStore';

const POSITIONS: Array<{ id: WatermarkPosition; label: string }> = [
  { id: 'top-left', label: 'Top Left' },
  { id: 'top-right', label: 'Top Right' },
  { id: 'center', label: 'Center' },
  { id: 'bottom-left', label: 'Bottom Left' },
  { id: 'bottom-right', label: 'Bottom Right' },
];

const OUTRO_FONTS: OutroFontStyle[] = [
  'Bricolage Grotesque',
  'Plus Jakarta Sans',
  'JetBrains Mono',
];

const OUTRO_BG_OPTIONS: Array<{ color: '#0B0D10' | '#000000' | '#091813'; label: string }> = [
  { color: '#0B0D10', label: 'Obsidian' },
  { color: '#000000', label: 'Pure Black' },
  { color: '#091813', label: 'Emerald Slate' },
];

export function BrandKitPanel() {
  const { brandKit, updateBrandKit } = useStudioStore();

  function handleLogoUpload(
    e: ChangeEvent<HTMLInputElement>,
    target: 'watermark' | 'outro'
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (target === 'watermark') {
          updateBrandKit({ watermarkDataUrl: reader.result, watermarkEnabled: true });
        } else {
          updateBrandKit({ outroLogoDataUrl: reader.result });
        }
      }
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="space-y-6">
      {/* Watermark Configuration */}
      <section className="rounded-xl border border-zinc-800 bg-[#12161B] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-100">
              Custom Watermark Overlay
            </h2>
            <p className="text-xs text-zinc-400">
              Baked across every stitched frame and Timeline Player preview.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-200">
            <input
              type="checkbox"
              checked={brandKit.watermarkEnabled}
              onChange={(e) => updateBrandKit({ watermarkEnabled: e.target.checked })}
              className="rounded border-zinc-700 bg-zinc-900 accent-emerald-500"
            />
            <span>Enable Watermark</span>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload PNG / SVG</span>
                <input
                  type="file"
                  accept="image/png,image/svg+xml,image/webp"
                  onChange={(e) => handleLogoUpload(e, 'watermark')}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                onClick={() =>
                  updateBrandKit({
                    watermarkDataUrl: createSampleBrandLogoDataUrl('OMNIFRAME'),
                    watermarkEnabled: true,
                  })
                }
                className="rounded-lg border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800"
              >
                Use Studio Crest
              </button>

              {brandKit.watermarkDataUrl && (
                <button
                  type="button"
                  aria-label="Remove watermark image"
                  onClick={() => updateBrandKit({ watermarkDataUrl: null })}
                  className="rounded-lg border border-zinc-800 p-2 text-zinc-400 hover:text-red-400"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-zinc-400">
                Anchor Position
              </span>
              <div className="flex flex-wrap gap-1.5">
                {POSITIONS.map((pos) => (
                  <button
                    key={pos.id}
                    type="button"
                    onClick={() => updateBrandKit({ watermarkPosition: pos.id })}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      brandKit.watermarkPosition === pos.id
                        ? 'bg-emerald-500 text-zinc-950 font-semibold'
                        : 'border border-zinc-800 bg-[#0B0D10] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {pos.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="wm-opacity"
                  className="mb-1 flex justify-between text-xs text-zinc-400 tabular-nums"
                >
                  <span>Opacity</span>
                  <span>{Math.round(brandKit.watermarkOpacity * 100)}%</span>
                </label>
                <input
                  id="wm-opacity"
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={brandKit.watermarkOpacity}
                  onChange={(e) =>
                    updateBrandKit({ watermarkOpacity: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-500"
                />
              </div>

              <div>
                <label
                  htmlFor="wm-scale"
                  className="mb-1 flex justify-between text-xs text-zinc-400 tabular-nums"
                >
                  <span>Scale</span>
                  <span>{Math.round(brandKit.watermarkScale * 100)}%</span>
                </label>
                <input
                  id="wm-scale"
                  type="range"
                  min={0.08}
                  max={0.35}
                  step={0.02}
                  value={brandKit.watermarkScale}
                  onChange={(e) =>
                    updateBrandKit({ watermarkScale: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-500"
                />
              </div>

              <div>
                <label
                  htmlFor="wm-padding"
                  className="mb-1 flex justify-between text-xs text-zinc-400 tabular-nums"
                >
                  <span>Safe Zone</span>
                  <span>{brandKit.safeZonePadding}px</span>
                </label>
                <input
                  id="wm-padding"
                  type="range"
                  min={8}
                  max={64}
                  step={4}
                  value={brandKit.safeZonePadding}
                  onChange={(e) =>
                    updateBrandKit({ safeZonePadding: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-500"
                />
              </div>
            </div>
          </div>

          {/* Safe-zone live preview */}
          <div className="space-y-1.5">
            <div className="font-mono text-[10px] text-zinc-500">
              16:9 SAFE-ZONE PREVIEW
            </div>
            <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-zinc-800 bg-[#0B0D10]">
              <div
                className="pointer-events-none absolute inset-3 rounded border border-dashed border-zinc-800"
                aria-hidden="true"
              />
            {brandKit.watermarkEnabled && brandKit.watermarkDataUrl && (
              <img
                src={brandKit.watermarkDataUrl}
                alt="Watermark preview"
                style={{
                  opacity: brandKit.watermarkOpacity,
                  width: `${brandKit.watermarkScale * 100}%`,
                  ...(brandKit.watermarkPosition === 'top-left' && {
                    top: `${Math.max(8, brandKit.safeZonePadding / 2)}px`,
                    left: `${Math.max(8, brandKit.safeZonePadding / 2)}px`,
                  }),
                  ...(brandKit.watermarkPosition === 'top-right' && {
                    top: `${Math.max(8, brandKit.safeZonePadding / 2)}px`,
                    right: `${Math.max(8, brandKit.safeZonePadding / 2)}px`,
                  }),
                  ...(brandKit.watermarkPosition === 'bottom-left' && {
                    bottom: `${Math.max(8, brandKit.safeZonePadding / 2)}px`,
                    left: `${Math.max(8, brandKit.safeZonePadding / 2)}px`,
                  }),
                  ...(brandKit.watermarkPosition === 'bottom-right' && {
                    bottom: `${Math.max(8, brandKit.safeZonePadding / 2)}px`,
                    right: `${Math.max(8, brandKit.safeZonePadding / 2)}px`,
                  }),
                  ...(brandKit.watermarkPosition === 'center' && {
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                  }),
                }}
                className="absolute h-auto object-contain"
              />
            )}
              </div>
            </div>
        </div>
      </section>

      {/* End Credits / Outro Builder */}
      <section className="rounded-xl border border-zinc-800 bg-[#12161B] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-100">
              Custom End Credits &amp; Outro Builder
            </h2>
            <p className="text-xs text-zinc-400">
              Appends a branded fade-to-outro slate onto the master timeline and export.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-200">
            <input
              type="checkbox"
              checked={brandKit.outroEnabled}
              onChange={(e) => updateBrandKit({ outroEnabled: e.target.checked })}
              className="rounded border-zinc-700 bg-zinc-900 accent-emerald-500"
            />
            <span>Include End Credits</span>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="space-y-3">
            <div>
              <label
                htmlFor="outro-title"
                className="mb-1 block text-xs font-medium text-zinc-400"
              >
                Outro Headline
              </label>
              <input
                id="outro-title"
                type="text"
                value={brandKit.outroTitle}
                onChange={(e) => updateBrandKit({ outroTitle: e.target.value })}
                className="w-full rounded-lg border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="outro-credits"
                className="mb-1 block text-xs font-medium text-zinc-400"
              >
                Credits Roll Lines
              </label>
              <textarea
                id="outro-credits"
                rows={3}
                value={brandKit.outroCredits}
                onChange={(e) => updateBrandKit({ outroCredits: e.target.value })}
                className="w-full rounded-lg border border-zinc-800 bg-[#0B0D10] p-2.5 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="outro-font"
                  className="mb-1 block text-xs font-medium text-zinc-400"
                >
                  Typography
                </label>
                <select
                  id="outro-font"
                  value={brandKit.outroFont}
                  onChange={(e) =>
                    updateBrandKit({ outroFont: e.target.value as OutroFontStyle })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-[#0B0D10] px-2.5 py-2 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
                >
                  {OUTRO_FONTS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="outro-duration"
                  className="mb-1 flex justify-between text-xs font-medium text-zinc-400 tabular-nums"
                >
                  <span>Duration</span>
                  <span>{brandKit.outroDurationSec}s</span>
                </label>
                <input
                  id="outro-duration"
                  type="range"
                  min={2}
                  max={8}
                  step={1}
                  value={brandKit.outroDurationSec}
                  onChange={(e) =>
                    updateBrandKit({ outroDurationSec: Number(e.target.value) })
                  }
                  className="mt-2 w-full accent-emerald-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5">
                {OUTRO_BG_OPTIONS.map((bg) => (
                  <button
                    key={bg.color}
                    type="button"
                    onClick={() => updateBrandKit({ outroBgColor: bg.color })}
                    className={`rounded-md px-2.5 py-1 text-xs ${
                      brandKit.outroBgColor === bg.color
                        ? 'bg-emerald-500 text-zinc-950 font-semibold'
                        : 'border border-zinc-800 bg-[#0B0D10] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#0B0D10] px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800">
                <Upload className="h-3 w-3" aria-hidden="true" />
                <span>Outro Logo</span>
                <input
                  type="file"
                  accept="image/png,image/svg+xml,image/webp"
                  onChange={(e) => handleLogoUpload(e, 'outro')}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {/* Live Outro Preview Slate */}
          <div
            style={{ backgroundColor: brandKit.outroBgColor }}
            className="flex aspect-video flex-col items-center justify-center rounded-lg border border-zinc-800 p-6 text-center"
          >
            {brandKit.outroLogoDataUrl && (
              <img
                src={brandKit.outroLogoDataUrl}
                alt="Outro brand logo"
                className="mb-3 h-9 w-auto object-contain"
              />
            )}
            <div
              style={{ fontFamily: brandKit.outroFont }}
              className="text-lg font-semibold text-zinc-100"
            >
              {brandKit.outroTitle || 'Directed on OmniFrame AI'}
            </div>
            <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-zinc-400">
              {brandKit.outroCredits}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

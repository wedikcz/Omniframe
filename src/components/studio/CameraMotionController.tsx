import { RotateCcw } from 'lucide-react';
import {
  CAMERA_PRESETS,
  DEFAULT_CAMERA_CONFIG,
  type CameraMotionConfig,
} from '../../lib/studioTypes.ts';

interface CameraMotionControllerProps {
  config: CameraMotionConfig;
  onChange: (partial: Partial<CameraMotionConfig>) => void;
}

const PRESET_CZ: Record<string, string> = {
  static: 'Statický stativ',
  dolly_zoom: 'Dolly Zoom',
  pan_left: 'Pan vlevo',
  pan_right: 'Pan vpravo',
  tilt_up: 'Náklon vzhůru',
  orbit_cw: '360° Orbit',
  bullet_time: 'Bullet Time',
  fpv_drone: 'FPV Dron',
};

export function CameraMotionController({ config, onChange }: CameraMotionControllerProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-zinc-200">Pohyb kamery</h3>
        <button
          type="button"
          onClick={() => onChange(DEFAULT_CAMERA_CONFIG)}
          className="inline-flex items-center gap-1 text-xs text-zinc-400 transition-colors hover:text-zinc-200"
        >
          <RotateCcw className="h-3 w-3" />
          Resetovat
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {CAMERA_PRESETS.map((preset) => {
          const active = config.preset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange({ preset: preset.id, ...preset.vector })}
              title={preset.description}
              className={`rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                active
                  ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/60'
                  : 'bg-zinc-900/90 text-zinc-300 hover:bg-zinc-800/90'
              }`}
            >
              <div className="truncate font-medium">{PRESET_CZ[preset.id] || preset.label}</div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-3 pt-1">
        {(
          [
            { key: 'pan', label: 'Pan', min: -10, max: 10, step: 1 },
            { key: 'tilt', label: 'Tilt', min: -10, max: 10, step: 1 },
            { key: 'zoom', label: 'Zoom', min: -10, max: 10, step: 1 },
            { key: 'roll', label: 'Náklon', min: -10, max: 10, step: 1 },
          ] as const
        ).map((axis) => (
          <label key={axis.key} className="block space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">{axis.label}</span>
              <span className="font-mono tabular-nums text-zinc-200">
                {config[axis.key] > 0 ? `+${config[axis.key]}` : config[axis.key]}
              </span>
            </div>
            <input
              type="range"
              min={axis.min}
              max={axis.max}
              step={axis.step}
              value={config[axis.key]}
              onChange={(e) => onChange({ [axis.key]: Number(e.target.value) })}
              className="h-1 w-full cursor-pointer appearance-none rounded bg-zinc-800 accent-amber-500"
            />
          </label>
        ))}
      </div>

      <label className="block space-y-1 pt-1">
        <div className="flex items-center justify-between text-xs">
          <span className="text-zinc-400">Tempo pohybu</span>
          <span className="font-mono tabular-nums text-zinc-200">
            {config.speed.toFixed(2)}×
          </span>
        </div>
        <input
          type="range"
          min={0.25}
          max={2.0}
          step={0.05}
          value={config.speed}
          onChange={(e) => onChange({ speed: Number(e.target.value) })}
          className="h-1 w-full cursor-pointer appearance-none rounded bg-zinc-800 accent-amber-500"
        />
      </label>
    </div>
  );
}

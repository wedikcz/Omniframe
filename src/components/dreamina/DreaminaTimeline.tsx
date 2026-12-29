import {
  Film,
  Music,
  Plus,
  Redo2,
  Scissors,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  DreaminaAudioTrack,
  DreaminaCaptionItem,
  DreaminaVideoClip,
} from '../../lib/studioTypes.ts';

interface DreaminaTimelineProps {
  clips: DreaminaVideoClip[];
  audioTracks: DreaminaAudioTrack[];
  captions: DreaminaCaptionItem[];
  durationSec: number;
  currentTimeSec: number;
  bpm: number;
  selectedItem: { track: 'video' | 'audio' | 'caption'; id: string } | null;
  canUndo: boolean;
  canRedo: boolean;
  onSeek: (timeSec: number) => void;
  onSelect: (item: { track: 'video' | 'audio' | 'caption'; id: string } | null) => void;
  onSplitAtPlayhead: () => void;
  onBeatSync: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onAddVideoClip: () => void;
  onAddAudioTrack: () => void;
  onAddCaption: () => void;
  onToggleMuteAudio: (id: string) => void;
  onDeleteSelected: () => void;
}

export function DreaminaTimeline({
  clips,
  audioTracks,
  captions,
  durationSec,
  currentTimeSec,
  bpm,
  selectedItem,
  canUndo,
  canRedo,
  onSeek,
  onSelect,
  onSplitAtPlayhead,
  onBeatSync,
  onUndo,
  onRedo,
  onAddVideoClip,
  onAddAudioTrack,
  onAddCaption,
  onToggleMuteAudio,
  onDeleteSelected,
}: DreaminaTimelineProps) {
  const safeDuration = Math.max(4, durationSec);
  const beatStepSec = 60 / Math.max(60, bpm);
  const beatCount = Math.min(80, Math.floor(safeDuration / beatStepSec));
  const tickCount = Math.min(16, Math.ceil(safeDuration));
  const pct = (t: number) => Math.max(0, Math.min(100, (t / safeDuration) * 100));

  const handleRulerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(Number((ratio * safeDuration).toFixed(2)));
  };

  return (
    <div className="flex shrink-0 flex-col border-t border-zinc-800/80 bg-[#0E1015]">
      {/* Horní lišta časové osy */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/70 px-3 py-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Zpět"
            className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Znovu"
            className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <span className="mx-1 h-4 w-px bg-zinc-800" />
          <button
            type="button"
            onClick={onSplitAtPlayhead}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Scissors className="h-3.5 w-3.5 text-amber-400" />
            Rozdělit
          </button>
          <button
            type="button"
            onClick={onBeatSync}
            className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/25"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Střih na beat ({bpm} BPM)
          </button>
          {selectedItem && (
            <button
              type="button"
              onClick={onDeleteSelected}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-red-300 hover:bg-red-950/60"
            >
              <Trash2 className="h-3 w-3" />
              Smazat
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={onAddVideoClip}
            className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-[#12151B] px-2 py-1 text-[11px] text-zinc-300 hover:border-zinc-600 hover:text-white"
          >
            <Plus className="h-3 w-3 text-amber-400" />
            Video klip
          </button>
          <button
            type="button"
            onClick={onAddAudioTrack}
            className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-[#12151B] px-2 py-1 text-[11px] text-zinc-300 hover:border-zinc-600 hover:text-white"
          >
            <Plus className="h-3 w-3 text-emerald-400" />
            Audio
          </button>
          <button
            type="button"
            onClick={onAddCaption}
            className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-[#12151B] px-2 py-1 text-[11px] text-zinc-300 hover:border-zinc-600 hover:text-white"
          >
            <Plus className="h-3 w-3 text-sky-400" />
            Titulek
          </button>
        </div>
      </div>

      {/* Více-stopé pruhy */}
      <div className="overflow-x-auto px-3 py-2">
        <div className="min-w-[680px] space-y-1.5">
          {/* Časové pravítko */}
          <div className="flex items-center gap-2">
            <div className="w-24 shrink-0 text-[10px] font-mono text-zinc-500">
              {currentTimeSec.toFixed(1)}s / {safeDuration.toFixed(1)}s
            </div>
            <div
              onClick={handleRulerClick}
              className="relative h-6 flex-1 cursor-pointer border-b border-zinc-800 bg-[#0B0D10]"
            >
              {Array.from({ length: tickCount + 1 }, (_, i) => {
                const t = (safeDuration / tickCount) * i;
                return (
                  <div
                    key={i}
                    style={{ left: `${pct(t)}%` }}
                    className="pointer-events-none absolute top-0 flex h-full flex-col justify-between"
                  >
                    <span className="h-2 w-px bg-zinc-600" />
                    <span className="pl-1 font-mono text-[9px] tabular-nums text-zinc-500">
                      {t.toFixed(0)}s
                    </span>
                  </div>
                );
              })}
              {/* Beat markery */}
              {Array.from({ length: beatCount }, (_, i) => (
                <span
                  key={`b-${i}`}
                  style={{ left: `${pct(i * beatStepSec)}%` }}
                  className="pointer-events-none absolute bottom-0 h-1.5 w-px bg-amber-500/40"
                />
              ))}
              {/* Playhead marker */}
              <div
                style={{ left: `${pct(currentTimeSec)}%` }}
                className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-amber-400"
              >
                <span className="absolute -left-1.5 -top-0.5 h-2.5 w-3 rounded-b bg-amber-400" />
              </div>
            </div>
          </div>

          {/* Video stopa */}
          <div className="flex items-stretch gap-2">
            <div className="flex w-24 shrink-0 items-center gap-1.5 text-[11px] font-medium text-zinc-300">
              <Film className="h-3.5 w-3.5 text-amber-400" />
              Video
            </div>
            <div className="relative h-12 flex-1 overflow-hidden border border-zinc-800/80 bg-[#0B0D10]">
              {clips.map((clip) => {
                const isSelected =
                  selectedItem?.track === 'video' && selectedItem.id === clip.id;
                return (
                  <button
                    key={clip.id}
                    type="button"
                    onClick={() => {
                      onSelect({ track: 'video', id: clip.id });
                      onSeek(clip.startSec);
                    }}
                    style={{
                      left: `${pct(clip.startSec)}%`,
                      width: `${Math.max(3, pct(clip.durationSec))}%`,
                    }}
                    className={`absolute inset-y-1 flex flex-col justify-between overflow-hidden rounded border px-2 py-1 text-left transition-colors ${
                      isSelected
                        ? 'z-10 border-amber-400 bg-amber-500/20 text-amber-100'
                        : 'border-zinc-700 bg-zinc-800/85 text-zinc-200 hover:border-amber-500/60'
                    }`}
                  >
                    <span className="truncate text-[10px] font-semibold">{clip.label}</span>
                    <div className="flex items-center gap-1.5 font-mono text-[9px] text-zinc-400">
                      <span>{clip.durationSec.toFixed(1)}s</span>
                      {clip.speed !== 1 && <span>{clip.speed}×</span>}
                      {clip.transition !== 'cut' && (
                        <span className="uppercase text-amber-300">{clip.transition}</span>
                      )}
                      {clip.beatLocked && <span className="text-emerald-400">♪</span>}
                    </div>
                  </button>
                );
              })}
              <div
                style={{ left: `${pct(currentTimeSec)}%` }}
                className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-amber-400/90"
              />
            </div>
          </div>

          {/* Titulková stopa */}
          <div className="flex items-stretch gap-2">
            <div className="flex w-24 shrink-0 items-center gap-1.5 text-[11px] font-medium text-zinc-300">
              <Type className="h-3.5 w-3.5 text-sky-400" />
              Titulky
            </div>
            <div className="relative h-8 flex-1 overflow-hidden border border-zinc-800/80 bg-[#0B0D10]">
              {captions.map((cap) => {
                const isSelected =
                  selectedItem?.track === 'caption' && selectedItem.id === cap.id;
                return (
                  <button
                    key={cap.id}
                    type="button"
                    onClick={() => {
                      onSelect({ track: 'caption', id: cap.id });
                      onSeek(cap.startSec);
                    }}
                    style={{
                      left: `${pct(cap.startSec)}%`,
                      width: `${Math.max(3, pct(cap.endSec - cap.startSec))}%`,
                    }}
                    className={`absolute inset-y-1 flex items-center overflow-hidden rounded border px-2 text-left text-[10px] transition-colors ${
                      isSelected
                        ? 'z-10 border-sky-400 bg-sky-500/25 text-sky-100'
                        : 'border-sky-800/70 bg-sky-950/60 text-sky-200 hover:border-sky-500'
                    }`}
                  >
                    <span className="truncate">{cap.text}</span>
                  </button>
                );
              })}
              <div
                style={{ left: `${pct(currentTimeSec)}%` }}
                className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-amber-400/90"
              />
            </div>
          </div>

          {/* Audio stopa */}
          <div className="flex items-stretch gap-2">
            <div className="flex w-24 shrink-0 items-center gap-1.5 text-[11px] font-medium text-zinc-300">
              <Music className="h-3.5 w-3.5 text-emerald-400" />
              Audio
            </div>
            <div className="relative h-8 flex-1 overflow-hidden border border-zinc-800/80 bg-[#0B0D10]">
              {audioTracks.map((track) => {
                const isSelected =
                  selectedItem?.track === 'audio' && selectedItem.id === track.id;
                return (
                  <div
                    key={track.id}
                    onClick={() => onSelect({ track: 'audio', id: track.id })}
                    style={{
                      left: `${pct(track.startSec)}%`,
                      width: `${Math.max(5, pct(track.durationSec))}%`,
                    }}
                    className={`absolute inset-y-1 flex cursor-pointer items-center justify-between gap-1 overflow-hidden rounded border px-2 text-[10px] transition-colors ${
                      track.muted
                        ? 'border-zinc-800 bg-zinc-900/70 text-zinc-500'
                        : isSelected
                        ? 'z-10 border-emerald-400 bg-emerald-500/25 text-emerald-100'
                        : 'border-emerald-800/70 bg-emerald-950/55 text-emerald-200 hover:border-emerald-500'
                    }`}
                  >
                    <span className="truncate">{track.label}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleMuteAudio(track.id);
                      }}
                      className="shrink-0 opacity-80 hover:opacity-100"
                      title={track.muted ? 'Zapnout zvuk' : 'Ztlumit'}
                    >
                      {track.muted ? (
                        <VolumeX className="h-3 w-3" />
                      ) : (
                        <Volume2 className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                );
              })}
              <div
                style={{ left: `${pct(currentTimeSec)}%` }}
                className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-amber-400/90"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

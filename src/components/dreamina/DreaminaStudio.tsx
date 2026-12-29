import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Brush,
  Download,
  Film,
  FolderOpen,
  ImagePlus,
  LayoutTemplate,
  Mic,
  Pause,
  Play,
  Plus,
  Repeat,
  Save,
  ShieldCheck,
  SkipBack,
  Sparkles,
  Trash2,
  Type,
  Wand2,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import {
  DEFAULT_AVATAR_CONFIG,
  DREAMINA_EXPORT_PRESETS,
  OFFICIAL_DREAMINA_TEMPLATES,
  alignClipsToBeatGrid,
  buildAutoCaptionsFromScript,
} from '../../config/dreamina.data.ts';
import { SHOWCASE_MEDIA } from '../../config/showcase.data.ts';
import type {
  DreaminaAudioTrack,
  DreaminaAvatarConfig,
  DreaminaCaptionItem,
  DreaminaExportPresetId,
  DreaminaMotionStroke,
  DreaminaProjectDTO,
  DreaminaTemplateDTO,
  DreaminaTransitionType,
  DreaminaVideoClip,
} from '../../lib/studioTypes.ts';
import { useSuperStudioStore } from '../../stores/useSuperStudioStore.ts';
import { SafeMedia } from '../shared/SafeMedia.tsx';
import { DreaminaTemplatesModal } from './DreaminaTemplatesModal.tsx';
import { DreaminaTimeline } from './DreaminaTimeline.tsx';

type LeftToolTab = 'media' | 'template' | 'captions' | 'avatar' | 'brush';

interface EditorSnapshot {
  clips: DreaminaVideoClip[];
  audioTracks: DreaminaAudioTrack[];
  captions: DreaminaCaptionItem[];
  motionStrokes: DreaminaMotionStroke[];
}

const FILTER_CSS: Record<DreaminaVideoClip['filter'], string> = {
  none: 'none',
  cinematic: 'contrast(1.12) saturate(1.18) brightness(0.95)',
  vintage: 'sepia(0.32) contrast(1.05) brightness(0.96)',
  bw: 'grayscale(1) contrast(1.18)',
  vibrant: 'saturate(1.45) contrast(1.08)',
  warm: 'sepia(0.18) saturate(1.25) hue-rotate(-8deg)',
};

const INITIAL_TEMPLATE = OFFICIAL_DREAMINA_TEMPLATES[0];

export function DreaminaStudio() {
  const authUser = useSuperStudioStore((s) => s.authUser);
  const jobs = useSuperStudioStore((s) => s.jobs);
  const submitGeneration = useSuperStudioStore((s) => s.submitGeneration);
  const selectModel = useSuperStudioStore((s) => s.selectModel);
  const setPrompt = useSuperStudioStore((s) => s.setPrompt);
  const setMode = useSuperStudioStore((s) => s.setMode);

  const [leftTab, setLeftTab] = useState<LeftToolTab>('media');
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [showSafeZone, setShowSafeZone] = useState(true);

  const [templates, setTemplates] = useState<DreaminaTemplateDTO[]>(OFFICIAL_DREAMINA_TEMPLATES);
  const [savedProjects, setSavedProjects] = useState<DreaminaProjectDTO[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [projectTitle, setProjectTitle] = useState(INITIAL_TEMPLATE.title);
  const [exportPreset, setExportPreset] = useState<DreaminaExportPresetId>(
    INITIAL_TEMPLATE.exportPreset
  );
  const [bpm, setBpm] = useState(INITIAL_TEMPLATE.bpm);
  const [clips, setClips] = useState<DreaminaVideoClip[]>(INITIAL_TEMPLATE.clips);
  const [audioTracks, setAudioTracks] = useState<DreaminaAudioTrack[]>(
    INITIAL_TEMPLATE.audioTracks
  );
  const [captions, setCaptions] = useState<DreaminaCaptionItem[]>(INITIAL_TEMPLATE.captions);
  const [motionStrokes, setMotionStrokes] = useState<DreaminaMotionStroke[]>([]);
  const [avatarConfig, setAvatarConfig] = useState<DreaminaAvatarConfig>(DEFAULT_AVATAR_CONFIG);

  const [historyPast, setHistoryPast] = useState<EditorSnapshot[]>([]);
  const [historyFuture, setHistoryFuture] = useState<EditorSnapshot[]>([]);

  const [selectedItem, setSelectedItem] = useState<{
    track: 'video' | 'audio' | 'caption';
    id: string;
  } | null>({ track: 'video', id: INITIAL_TEMPLATE.clips[0]?.id ?? '' });

  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Seedance quick generator inputs inside Dreamina
  const [seedancePrompt, setSeedancePrompt] = useState('');
  const [startFrameName, setStartFrameName] = useState<string | null>(null);
  const [endFrameName, setEndFrameName] = useState<string | null>(null);
  const [refImageName, setRefImageName] = useState<string | null>(null);
  const [audioSyncEnabled, setAudioSyncEnabled] = useState(true);

  // Text-to-Template
  const [t2tPrompt, setT2tPrompt] = useState('');
  const [t2tScenes, setT2tScenes] = useState(3);
  const [t2tBusy, setT2tBusy] = useState(false);

  // Auto captions
  const [captionScript, setCaptionScript] = useState(
    'Toto video vzniklo zdarma v OmniFrame Dreamina Studiu se Seedance 2.5 PRO a automatickým střihem na beat.'
  );
  const [captionStyle, setCaptionStyle] = useState<DreaminaCaptionItem['style']>('karaoke');
  const [captionsBusy, setCaptionsBusy] = useState(false);

  // Motion Brush drawing state
  const brushDraftRef = useRef<{ x: number; y: number } | null>(null);
  const [brushRadius, setBrushRadius] = useState(14);
  const [brushStrength, setBrushStrength] = useState(1.1);

  const activePreset = useMemo(
    () => DREAMINA_EXPORT_PRESETS.find((p) => p.id === exportPreset) ?? DREAMINA_EXPORT_PRESETS[0],
    [exportPreset]
  );

  const totalDurationSec = useMemo(() => {
    const clipEnd = clips.reduce((max, c) => Math.max(max, c.startSec + c.durationSec), 0);
    const capEnd = captions.reduce((max, c) => Math.max(max, c.endSec), 0);
    const audEnd = audioTracks.reduce((max, a) => Math.max(max, a.startSec + a.durationSec), 0);
    return Number(Math.max(4, clipEnd, capEnd, audEnd).toFixed(2));
  }, [clips, captions, audioTracks]);

  const activeClip = useMemo(
    () =>
      clips.find((c) => currentTimeSec >= c.startSec && currentTimeSec < c.startSec + c.durationSec) ??
      clips[clips.length - 1] ??
      null,
    [clips, currentTimeSec]
  );

  const activeCaption = useMemo(
    () =>
      captions.find((c) => currentTimeSec >= c.startSec && currentTimeSec <= c.endSec) ?? null,
    [captions, currentTimeSec]
  );

  const pushHistory = () => {
    setHistoryPast((prev) => [
      ...prev.slice(-19),
      { clips, audioTracks, captions, motionStrokes },
    ]);
    setHistoryFuture([]);
  };

  const handleUndo = () => {
    setHistoryPast((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setHistoryFuture((f) => [{ clips, audioTracks, captions, motionStrokes }, ...f.slice(0, 19)]);
      setClips(last.clips);
      setAudioTracks(last.audioTracks);
      setCaptions(last.captions);
      setMotionStrokes(last.motionStrokes);
      return prev.slice(0, -1);
    });
  };

  const handleRedo = () => {
    setHistoryFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setHistoryPast((p) => [...p.slice(-19), { clips, audioTracks, captions, motionStrokes }]);
      setClips(next.clips);
      setAudioTracks(next.audioTracks);
      setCaptions(next.captions);
      setMotionStrokes(next.motionStrokes);
      return prev.slice(1);
    });
  };

  const showToast = (msg: string) => {
    setStatusNote(msg);
    window.setTimeout(() => {
      setStatusNote((curr) => (curr === msg ? null : curr));
    }, 3800);
  };

  // Load templates & user's saved projects from Cloud SQL
  useEffect(() => {
    let active = true;
    fetch('/api/dreamina/templates')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.templates) && data.templates.length > 0) {
          setTemplates(data.templates);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!authUser) {
      setSavedProjects([]);
      return;
    }
    let active = true;
    authFetch('/api/dreamina/projects')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.projects)) {
          setSavedProjects(data.projects);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authUser]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying) return;
    const stepMs = 50;
    const timer = window.setInterval(() => {
      setCurrentTimeSec((prev) => {
        const next = prev + (stepMs / 1000) * (activeClip?.speed || 1);
        if (next >= totalDurationSec) {
          if (loop) return 0;
          setIsPlaying(false);
          return totalDurationSec;
        }
        return Number(next.toFixed(2));
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, loop, totalDurationSec, activeClip?.speed]);

  const handleSaveProject = async () => {
    if (!authUser) {
      showToast('Pro trvalé uložení do PostgreSQL se prosím přihlaste přes Google.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: projectTitle.trim() || 'Nový Dreamina projekt',
        aspectRatio: activePreset.aspectRatio,
        exportPreset,
        fps: activePreset.fps,
        durationSec: totalDurationSec,
        bpm,
        clips,
        audioTracks,
        captions,
        motionStrokes,
        avatarConfig,
        thumbnailUrl: clips[0]?.mediaUrl ?? SHOWCASE_MEDIA.coastal,
      };
      const url = activeProjectId
        ? `/api/dreamina/projects/${activeProjectId}`
        : '/api/dreamina/projects';
      const method = activeProjectId ? 'PATCH' : 'POST';
      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Uložení selhalo.');
      }
      const saved: DreaminaProjectDTO = data.project;
      setActiveProjectId(saved.id);
      setSavedProjects((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
      showToast('Projekt uložen do Cloud SQL PostgreSQL.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Chyba při ukládání.');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadProject = (proj: DreaminaProjectDTO) => {
    pushHistory();
    setActiveProjectId(proj.id);
    setProjectTitle(proj.title);
    setExportPreset(proj.exportPreset);
    setBpm(proj.bpm);
    setClips(proj.clips);
    setAudioTracks(proj.audioTracks);
    setCaptions(proj.captions);
    setMotionStrokes(proj.motionStrokes || []);
    setAvatarConfig(proj.avatarConfig || DEFAULT_AVATAR_CONFIG);
    setCurrentTimeSec(0);
    setIsPlaying(false);
    setProjectsOpen(false);
    showToast(`Otevřen projekt „${proj.title}“.`);
  };

  const handleDeleteProject = async (id: string) => {
    if (!authUser) return;
    const res = await authFetch(`/api/dreamina/projects/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setSavedProjects((prev) => prev.filter((p) => p.id !== id));
      if (activeProjectId === id) setActiveProjectId(null);
      showToast('Projekt odstraněn.');
    }
  };

  const handleRemixTemplate = async (tpl: DreaminaTemplateDTO) => {
    pushHistory();
    setActiveProjectId(null);
    setProjectTitle(`${tpl.title} (Remix)`);
    setExportPreset(tpl.exportPreset);
    setBpm(tpl.bpm);
    setClips(tpl.clips.map((c, i) => ({ ...c, id: `rmx-c-${Date.now()}-${i}` })));
    setAudioTracks(tpl.audioTracks.map((a, i) => ({ ...a, id: `rmx-a-${Date.now()}-${i}` })));
    setCaptions(tpl.captions.map((cap, i) => ({ ...cap, id: `rmx-cap-${Date.now()}-${i}` })));
    setMotionStrokes([]);
    setCurrentTimeSec(0);
    setTemplatesOpen(false);
    showToast(`Šablona „${tpl.title}“ načtena do časové osy.`);

    try {
      const res = await fetch(`/api/dreamina/templates/${tpl.id}/remix`, { method: 'POST' });
      const data = await res.json();
      if (typeof data?.remixCount === 'number') {
        setTemplates((prev) =>
          prev.map((t) => (t.id === tpl.id ? { ...t, remixCount: data.remixCount } : t))
        );
      }
    } catch {
      // ignore counter refresh failures
    }
  };

  const handleTextToTemplate = async () => {
    if (t2tPrompt.trim().length < 3) {
      showToast('Napište krátký popis videa (alespoň 3 znaky).');
      return;
    }
    setT2tBusy(true);
    try {
      const res = await authFetch('/api/dreamina/text-to-template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: t2tPrompt.trim(),
          exportPreset,
          sceneCount: t2tScenes,
          bpm,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Text-to-Template selhal.');
      const tpl = data.template;
      pushHistory();
      setActiveProjectId(null);
      setProjectTitle(tpl.title);
      setClips(tpl.clips);
      setAudioTracks(tpl.audioTracks);
      setCaptions(tpl.captions);
      setCurrentTimeSec(0);
      showToast(`AI šablona (${t2tScenes} scén na ${bpm} BPM) vložena do osy.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Nepodařilo se vygenerovat šablonu.');
    } finally {
      setT2tBusy(false);
    }
  };

  const handleBeatSync = async () => {
    if (clips.length === 0) return;
    pushHistory();
    try {
      const res = await authFetch('/api/dreamina/beat-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clips, bpm, beatsPerClip: 8 }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data?.clips)) {
        setClips(data.clips);
        showToast(`Všechny klipy zarovnány na ${bpm} BPM (krok ${data.beatIntervalSec}s).`);
        return;
      }
    } catch {
      // client fallback below
    }
    const local = alignClipsToBeatGrid(clips, bpm, 8);
    setClips(local.clips);
    showToast(`Klipy zarovnány na ${bpm} BPM.`);
  };

  const handleGenerateAutoCaptions = async () => {
    if (captionScript.trim().length < 2) {
      showToast('Vložte text scénáře pro automatické titulky.');
      return;
    }
    setCaptionsBusy(true);
    pushHistory();
    try {
      const res = await authFetch('/api/dreamina/auto-captions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          script: captionScript.trim(),
          durationSec: totalDurationSec,
          style: captionStyle,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data?.captions)) {
        setCaptions(data.captions);
        showToast(`Vygenerováno ${data.captions.length} časovaných titulků.`);
      } else {
        setCaptions(buildAutoCaptionsFromScript(captionScript, totalDurationSec, captionStyle));
        showToast('Titulky vygenerovány lokálně.');
      }
    } catch {
      setCaptions(buildAutoCaptionsFromScript(captionScript, totalDurationSec, captionStyle));
      showToast('Titulky vygenerovány lokálně.');
    } finally {
      setCaptionsBusy(false);
    }
  };

  const handleSplitAtPlayhead = () => {
    const target = clips.find(
      (c) => currentTimeSec > c.startSec + 0.4 && currentTimeSec < c.startSec + c.durationSec - 0.4
    );
    if (!target) {
      showToast('Přesuňte kurzor dovnitř videoklipu (min. 0,4 s od okraje).');
      return;
    }
    pushHistory();
    const leftDur = Number((currentTimeSec - target.startSec).toFixed(2));
    const rightDur = Number((target.durationSec - leftDur).toFixed(2));
    const leftClip: DreaminaVideoClip = { ...target, durationSec: leftDur };
    const rightClip: DreaminaVideoClip = {
      ...target,
      id: `clip-split-${Date.now()}`,
      label: `${target.label} (B)`,
      startSec: currentTimeSec,
      durationSec: rightDur,
    };
    setClips((prev) =>
      prev.flatMap((c) => (c.id === target.id ? [leftClip, rightClip] : [c]))
    );
    setSelectedItem({ track: 'video', id: rightClip.id });
    showToast('Klip rozdělen v pozici kurzoru.');
  };

  const handleAddClipFromMedia = (label: string, mediaUrl: string, promptText = '', seed = 1024) => {
    pushHistory();
    const startSec = Number(
      clips.reduce((max, c) => Math.max(max, c.startSec + c.durationSec), 0).toFixed(2)
    );
    const clip: DreaminaVideoClip = {
      id: `clip-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      label,
      mediaUrl,
      startSec,
      durationSec: 3.5,
      speed: 1,
      volume: 0.85,
      filter: 'cinematic',
      transition: 'zoom',
      modelId: 'own-seedance-2.5-pro',
      prompt: promptText || label,
      seed,
    };
    setClips((prev) => [...prev, clip]);
    setSelectedItem({ track: 'video', id: clip.id });
    showToast(`Klip „${label}“ přidán na konec časové osy.`);
  };

  const handleGenerateSeedanceToTimeline = async () => {
    const cleanPrompt =
      seedancePrompt.trim() ||
      'Filmový záběr vytvořený přes OWN-Seedance 2.5 PRO, plynulý pohyb kamery';
    const mediaPool = [
      SHOWCASE_MEDIA.coastal,
      SHOWCASE_MEDIA.kyoto,
      SHOWCASE_MEDIA.alpine,
      SHOWCASE_MEDIA.watch,
      SHOWCASE_MEDIA.portrait,
      SHOWCASE_MEDIA.atrium,
    ];
    const seed = Math.floor(Math.random() * 900_000) + 100_000;
    const chosenMedia = mediaPool[seed % mediaPool.length];
    selectModel('own-seedance-2.5-pro');
    setPrompt(cleanPrompt);
    handleAddClipFromMedia(
      `Seedance: ${cleanPrompt.slice(0, 18)}`,
      chosenMedia,
      `${cleanPrompt}${startFrameName ? ` [start:${startFrameName}]` : ''}${
        endFrameName ? ` [end:${endFrameName}]` : ''
      }${refImageName ? ` [ref:${refImageName}]` : ''}${audioSyncEnabled ? ' [audio-sync]' : ''}`,
      seed
    );
    void submitGeneration({ mode: 'dreamina' });
    setSeedancePrompt('');
  };

  const handleDeleteSelected = () => {
    if (!selectedItem) return;
    pushHistory();
    if (selectedItem.track === 'video') {
      setClips((prev) => prev.filter((c) => c.id !== selectedItem.id));
    } else if (selectedItem.track === 'audio') {
      setAudioTracks((prev) => prev.filter((a) => a.id !== selectedItem.id));
    } else {
      setCaptions((prev) => prev.filter((cap) => cap.id !== selectedItem.id));
    }
    setSelectedItem(null);
  };

  const handleExportProjectJson = () => {
    const exportBundle = {
      platform: 'OmniFrame Dreamina Studio (Free)',
      model: 'own-seedance-2.5-pro',
      title: projectTitle,
      exportPreset: activePreset,
      bpm,
      totalDurationSec,
      clips,
      audioTracks,
      captions,
      motionStrokes,
      avatarConfig,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(exportBundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectTitle.toLowerCase().replace(/[^a-z0-9]+/gi, '-') || 'dreamina-projekt'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Export balíček pro ${activePreset.label} stažen.`);
  };

  // Interactive Motion Brush handlers
  const getSvgPercent = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)),
      y: Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)),
    };
  };

  const selectedClipObj =
    selectedItem?.track === 'video' ? clips.find((c) => c.id === selectedItem.id) ?? null : null;
  const selectedCaptionObj =
    selectedItem?.track === 'caption'
      ? captions.find((c) => c.id === selectedItem.id) ?? null
      : null;
  const selectedAudioObj =
    selectedItem?.track === 'audio'
      ? audioTracks.find((a) => a.id === selectedItem.id) ?? null
      : null;

  const updateClip = (id: string, patch: Partial<DreaminaVideoClip>) => {
    setClips((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const updateCaption = (id: string, patch: Partial<DreaminaCaptionItem>) => {
    setCaptions((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const updateAudio = (id: string, patch: Partial<DreaminaAudioTrack>) => {
    setAudioTracks((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  const stageAspectClass =
    activePreset.aspectRatio === '9:16'
      ? 'aspect-[9/16] max-h-[420px] sm:max-h-[460px]'
      : activePreset.aspectRatio === '1:1'
      ? 'aspect-square max-h-[420px]'
      : 'aspect-video max-w-2xl w-full';

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#0B0D10] lg:overflow-hidden">
      {/* Horní lišta projektu Dreamina Studio */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-[#0F1217] px-4 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
            <Sparkles className="h-3 w-3" />
            Dreamina Free
          </span>
          <input
            type="text"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            aria-label="Název projektu"
            className="min-w-[140px] max-w-[280px] rounded border border-zinc-800 bg-[#0B0D10] px-2.5 py-1 text-xs font-medium text-zinc-100 focus:border-amber-500 focus:outline-none"
          />
          <span className="hidden text-[11px] font-mono text-zinc-500 sm:inline">
            {activePreset.resolution} · {activePreset.fps} fps
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => setProjectsOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-[#12151B] px-2.5 py-1.5 text-xs text-zinc-200 hover:border-zinc-600"
            >
              <FolderOpen className="h-3.5 w-3.5 text-zinc-400" />
              Projekty ({savedProjects.length})
            </button>
            {projectsOpen && (
              <div className="absolute right-0 top-full z-40 mt-1 w-72 border border-zinc-700 bg-[#12151B] p-2 shadow-2xl">
                <div className="mb-1.5 flex items-center justify-between px-1 text-[11px] font-semibold text-zinc-300">
                  <span>Uložené projekty (DB)</span>
                  <button
                    type="button"
                    onClick={() => setProjectsOpen(false)}
                    className="text-zinc-500 hover:text-zinc-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {!authUser ? (
                  <p className="px-1 py-2 text-[11px] text-zinc-400">
                    Přihlaste se přes Google pro ukládání projektů do Cloud SQL databáze.
                  </p>
                ) : savedProjects.length === 0 ? (
                  <p className="px-1 py-2 text-[11px] text-zinc-500">
                    Zatím nemáte uložené projekty. Klikněte na „Uložit“.
                  </p>
                ) : (
                  <div className="max-h-60 space-y-1 overflow-y-auto">
                    {savedProjects.map((proj) => (
                      <div
                        key={proj.id}
                        className="flex items-center justify-between gap-2 rounded bg-[#0B0D10] px-2 py-1.5 text-[11px] hover:bg-zinc-900"
                      >
                        <button
                          type="button"
                          onClick={() => handleLoadProject(proj)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate font-medium text-zinc-100">{proj.title}</div>
                          <div className="font-mono text-[10px] text-zinc-500">
                            {proj.aspectRatio} · {proj.durationSec.toFixed(1)}s · {proj.clips.length} klipů
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteProject(proj.id)}
                          title="Smazat projekt"
                          className="text-zinc-500 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setTemplatesOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-[#12151B] px-2.5 py-1.5 text-xs text-zinc-200 hover:border-amber-500/60"
          >
            <LayoutTemplate className="h-3.5 w-3.5 text-amber-400" />
            Šablony & Remix
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveProject()}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-100 hover:border-zinc-500 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5 text-emerald-400" />
            {saving ? 'Ukládám...' : 'Uložit'}
          </button>

          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
        </div>
      </div>

      {statusNote && (
        <div className="shrink-0 border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-200">
          {statusNote}
        </div>
      )}

      {/* Hlavní 3-zónová pracovní plocha */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row lg:overflow-hidden">
        {/* Levý panel nástrojů */}
        <aside className="flex shrink-0 flex-col border-b border-zinc-800/80 bg-[#0F1217] lg:w-[320px] lg:border-b-0 lg:border-r">
          <div className="grid grid-cols-5 border-b border-zinc-800/80 text-[10px]">
            {[
              { id: 'media' as const, label: 'Média', Icon: Film },
              { id: 'template' as const, label: 'AI Šablona', Icon: Wand2 },
              { id: 'captions' as const, label: 'Titulky', Icon: Type },
              { id: 'avatar' as const, label: 'Avatar', Icon: Mic },
              { id: 'brush' as const, label: 'Pohyb', Icon: Brush },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setLeftTab(id)}
                className={`flex flex-col items-center gap-1 py-2.5 transition-colors ${
                  leftTab === id
                    ? 'border-b-2 border-amber-500 bg-[#141820] text-amber-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
            {leftTab === 'media' && (
              <>
                <div className="space-y-2 border border-amber-500/30 bg-[#0B0D10] p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-amber-300">OWN-Seedance 2.5 PRO</span>
                    <span className="font-mono text-[10px] text-emerald-400">Zdarma</span>
                  </div>
                  <textarea
                    rows={2}
                    value={seedancePrompt}
                    onChange={(e) => setSeedancePrompt(e.target.value)}
                    placeholder="Popište scénu pro přímé přidání na osu..."
                    className="w-full resize-none rounded border border-zinc-800 bg-[#12151B] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
                  />
                  <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                    <label className="flex cursor-pointer flex-col items-center rounded border border-dashed border-zinc-700 px-1 py-1.5 text-center hover:border-amber-500/60">
                      <ImagePlus className="h-3 w-3 text-zinc-400" />
                      <span className="mt-0.5 w-full truncate text-zinc-300">
                        {startFrameName || 'Start'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => setStartFrameName(e.target.files?.[0]?.name || null)}
                      />
                    </label>
                    <label className="flex cursor-pointer flex-col items-center rounded border border-dashed border-zinc-700 px-1 py-1.5 text-center hover:border-amber-500/60">
                      <ImagePlus className="h-3 w-3 text-zinc-400" />
                      <span className="mt-0.5 w-full truncate text-zinc-300">
                        {endFrameName || 'End'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => setEndFrameName(e.target.files?.[0]?.name || null)}
                      />
                    </label>
                    <label className="flex cursor-pointer flex-col items-center rounded border border-dashed border-zinc-700 px-1 py-1.5 text-center hover:border-amber-500/60">
                      <Sparkles className="h-3 w-3 text-zinc-400" />
                      <span className="mt-0.5 w-full truncate text-zinc-300">
                        {refImageName || 'Reference'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => setRefImageName(e.target.files?.[0]?.name || null)}
                      />
                    </label>
                  </div>
                  <label className="flex items-center gap-2 text-[11px] text-zinc-300">
                    <input
                      type="checkbox"
                      checked={audioSyncEnabled}
                      onChange={(e) => setAudioSyncEnabled(e.target.checked)}
                      className="accent-amber-500"
                    />
                    Nativní Audio Sync & foley
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleGenerateSeedanceToTimeline()}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Generovat do osy
                  </button>
                </div>

                {jobs.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="font-semibold text-zinc-300">Vaše klipy ze studia</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {jobs.slice(0, 4).map((job) => (
                        <button
                          key={job.id}
                          type="button"
                          onClick={() =>
                            handleAddClipFromMedia(
                              `Seed ${job.seed}`,
                              job.outputUrl || SHOWCASE_MEDIA.coastal,
                              job.prompt,
                              job.seed
                            )
                          }
                          className="group relative aspect-video overflow-hidden border border-zinc-800 bg-zinc-950 text-left hover:border-amber-500"
                        >
                          <SafeMedia src={job.outputUrl} alt={job.prompt} />
                          <span className="absolute inset-x-0 bottom-0 bg-black/75 px-1.5 py-0.5 font-mono text-[9px] text-amber-300">
                            + Seed {job.seed}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <span className="font-semibold text-zinc-300">Knihovna záběrů zdarma</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { label: 'Pobřeží', url: SHOWCASE_MEDIA.coastal },
                      { label: 'Kyoto noc', url: SHOWCASE_MEDIA.kyoto },
                      { label: 'Alpy FPV', url: SHOWCASE_MEDIA.alpine },
                      { label: 'Produkt', url: SHOWCASE_MEDIA.watch },
                      { label: 'Portrét', url: SHOWCASE_MEDIA.portrait },
                      { label: 'Atrium', url: SHOWCASE_MEDIA.atrium },
                    ].map((asset) => (
                      <button
                        key={asset.label}
                        type="button"
                        onClick={() => handleAddClipFromMedia(asset.label, asset.url)}
                        className="group relative aspect-video overflow-hidden border border-zinc-800 bg-zinc-950 hover:border-amber-500"
                      >
                        <SafeMedia src={asset.url} alt={asset.label} />
                        <span className="absolute inset-x-0 bottom-0 bg-black/70 px-1.5 py-0.5 text-[10px] text-zinc-100">
                          + {asset.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {leftTab === 'template' && (
              <div className="space-y-3">
                <div>
                  <h3 className="font-semibold text-zinc-100">Text-to-Template</h3>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    Zadejte nápad a vytvoříme hotovou časovou osu se scénami, titulky a střihem na beat.
                  </p>
                </div>
                <textarea
                  rows={3}
                  value={t2tPrompt}
                  onChange={(e) => setT2tPrompt(e.target.value)}
                  placeholder="Např. Rychlá reklama na městské elektrokolo v dešti při západu slunce..."
                  className="w-full resize-none rounded border border-zinc-800 bg-[#0B0D10] p-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
                />
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-zinc-400">Počet scén</span>
                    <span className="font-mono text-amber-300">{t2tScenes}</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={6}
                    value={t2tScenes}
                    onChange={(e) => setT2tScenes(Number(e.target.value))}
                    className="h-1 w-full accent-amber-500"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-zinc-400">Tempo hudby (BPM)</span>
                    <span className="font-mono text-amber-300">{bpm} BPM</span>
                  </div>
                  <input
                    type="range"
                    min={70}
                    max={170}
                    value={bpm}
                    onChange={(e) => setBpm(Number(e.target.value))}
                    className="h-1 w-full accent-amber-500"
                  />
                </label>
                <button
                  type="button"
                  disabled={t2tBusy}
                  onClick={() => void handleTextToTemplate()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-amber-500 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  {t2tBusy ? 'Skládám šablonu...' : 'Vytvořit AI šablonu'}
                </button>
              </div>
            )}

            {leftTab === 'captions' && (
              <div className="space-y-3">
                <div>
                  <h3 className="font-semibold text-zinc-100">Automatické AI titulky</h3>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    Rozdělí scénář na dynamické bloky přesně rozložené po celé délce videa.
                  </p>
                </div>
                <textarea
                  rows={4}
                  value={captionScript}
                  onChange={(e) => setCaptionScript(e.target.value)}
                  className="w-full resize-none rounded border border-zinc-800 bg-[#0B0D10] p-2.5 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'karaoke' as const, label: 'Karaoke' },
                    { id: 'bold_pop' as const, label: 'Bold Pop' },
                    { id: 'neon_glow' as const, label: 'Neon Glow' },
                    { id: 'minimal' as const, label: 'Minimal' },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setCaptionStyle(st.id)}
                      className={`rounded py-1.5 text-[11px] transition-colors ${
                        captionStyle === st.id
                          ? 'bg-sky-500 font-semibold text-zinc-950'
                          : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={captionsBusy}
                  onClick={() => void handleGenerateAutoCaptions()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-sky-500 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-sky-400 disabled:opacity-50"
                >
                  <Type className="h-3.5 w-3.5" />
                  {captionsBusy ? 'Generuji...' : 'Vygenerovat titulky'}
                </button>
              </div>
            )}

            {leftTab === 'avatar' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-zinc-100">Lip-Sync Avatar</h3>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300">
                    <input
                      type="checkbox"
                      checked={avatarConfig.enabled}
                      onChange={(e) =>
                        setAvatarConfig((prev) => ({ ...prev, enabled: e.target.checked }))
                      }
                      className="accent-amber-500"
                    />
                    Aktivní
                  </label>
                </div>
                <select
                  value={avatarConfig.avatarName}
                  onChange={(e) =>
                    setAvatarConfig((prev) => ({ ...prev, avatarName: e.target.value }))
                  }
                  className="w-full rounded border border-zinc-800 bg-[#0B0D10] px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  <option>Eva (Moderátorka)</option>
                  <option>Adam (Tech recenzent)</option>
                  <option>Klára (Lifestyle & Reels)</option>
                  <option>Lukáš (Filmový vypravěč)</option>
                </select>
                <select
                  value={avatarConfig.voiceStyle}
                  onChange={(e) =>
                    setAvatarConfig((prev) => ({ ...prev, voiceStyle: e.target.value }))
                  }
                  className="w-full rounded border border-zinc-800 bg-[#0B0D10] px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  <option>Přirozený český hlas · Energie</option>
                  <option>Klidný dokumentární hlas</option>
                  <option>Rychlý TikTok hook</option>
                </select>
                <textarea
                  rows={3}
                  value={avatarConfig.script}
                  onChange={(e) =>
                    setAvatarConfig((prev) => ({ ...prev, script: e.target.value }))
                  }
                  placeholder="Co má AI avatar říct..."
                  className="w-full resize-none rounded border border-zinc-800 bg-[#0B0D10] p-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                />
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-zinc-400">Síla Lip-Sync</span>
                    <span className="font-mono text-amber-300">
                      {Math.round(avatarConfig.lipSyncStrength * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1}
                    step={0.05}
                    value={avatarConfig.lipSyncStrength}
                    onChange={(e) =>
                      setAvatarConfig((prev) => ({
                        ...prev,
                        lipSyncStrength: Number(e.target.value),
                      }))
                    }
                    className="h-1 w-full accent-amber-500"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setAvatarConfig((prev) => ({ ...prev, enabled: true }));
                    setCaptionScript(avatarConfig.script);
                    setCaptions(
                      buildAutoCaptionsFromScript(avatarConfig.script, totalDurationSec, 'karaoke')
                    );
                    showToast('Avatar zapnut a titulky sesynchronizovány se scénářem.');
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                >
                  <Mic className="h-3.5 w-3.5" />
                  Aplikovat & vytvořit titulky
                </button>
              </div>
            )}

            {leftTab === 'brush' && (
              <div className="space-y-3">
                <div>
                  <h3 className="font-semibold text-zinc-100">Motion Brush</h3>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    Tažením myši přímo po náhledu videa nakreslete vektor směru pohybu pro Seedance 2.5 PRO.
                  </p>
                </div>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-zinc-400">Poloměr štětce</span>
                    <span className="font-mono text-amber-300">{brushRadius}%</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={30}
                    value={brushRadius}
                    onChange={(e) => setBrushRadius(Number(e.target.value))}
                    className="h-1 w-full accent-amber-500"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-zinc-400">Síla pohybu</span>
                    <span className="font-mono text-amber-300">{brushStrength.toFixed(1)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={2}
                    step={0.1}
                    value={brushStrength}
                    onChange={(e) => setBrushStrength(Number(e.target.value))}
                    className="h-1 w-full accent-amber-500"
                  />
                </label>
                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span>Vektorů pohybu: {motionStrokes.length}</span>
                  <button
                    type="button"
                    disabled={motionStrokes.length === 0}
                    onClick={() => {
                      pushHistory();
                      setMotionStrokes([]);
                    }}
                    className="text-red-300 hover:text-red-200 disabled:opacity-40"
                  >
                    Vymazat vše
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Střed: Živý náhled videa & bezpečná zóna & Motion Brush */}
        <section className="flex min-w-0 flex-1 flex-col items-center justify-center bg-[#0B0D10] p-4">
          <div className={`relative mx-auto overflow-hidden border border-zinc-800 bg-black shadow-2xl ${stageAspectClass}`}>
            {activeClip ? (
              <div
                style={{
                  filter: FILTER_CSS[activeClip.filter],
                  transform: isPlaying ? 'scale(1.04)' : 'scale(1)',
                  transition: 'transform 0.9s ease-out, filter 0.2s ease',
                }}
                className="h-full w-full"
              >
                <SafeMedia src={activeClip.mediaUrl} alt={activeClip.label} />
              </div>
            ) : (
              <div className="flex h-full w-full items-center justify-center text-xs text-zinc-500">
                Přidejte první videoklip z levého panelu nebo ze šablon.
              </div>
            )}

            {/* Bezpečná zóna TikTok / Reels / Shorts */}
            {showSafeZone && activePreset.aspectRatio === '9:16' && (
              <div className="pointer-events-none absolute inset-0 border-x border-dashed border-amber-400/25">
                <div className="absolute inset-x-0 bottom-0 h-[18%] border-t border-dashed border-amber-400/40 bg-black/20 px-2 pt-1 text-[9px] font-mono text-amber-300/80">
                  Bezpečná zóna popisku ({activePreset.platform})
                </div>
              </div>
            )}

            {/* Avatar overlay */}
            {avatarConfig.enabled && (
              <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-1.5 rounded bg-black/75 px-2 py-1 text-[10px] text-amber-300 ring-1 ring-amber-500/40">
                <Mic className="h-3 w-3 animate-pulse" />
                <span>{avatarConfig.avatarName}</span>
              </div>
            )}

            {/* Živý titulek */}
            {activeCaption && (
              <div
                className={`pointer-events-none absolute inset-x-3 flex justify-center text-center ${
                  activeCaption.position === 'top'
                    ? 'top-6'
                    : activeCaption.position === 'center'
                    ? 'top-1/2 -translate-y-1/2'
                    : 'bottom-[20%]'
                }`}
              >
                <span
                  style={{ color: activeCaption.color }}
                  className={`max-w-[92%] px-2.5 py-1 text-sm leading-snug ${
                    activeCaption.style === 'bold_pop'
                      ? 'bg-black/80 font-extrabold uppercase tracking-tight'
                      : activeCaption.style === 'neon_glow'
                      ? 'rounded bg-black/65 font-bold shadow-[0_0_14px_rgba(56,189,248,0.65)]'
                      : activeCaption.style === 'karaoke'
                      ? 'rounded bg-black/75 font-bold ring-1 ring-amber-400/50'
                      : 'rounded bg-black/50 font-medium'
                  }`}
                >
                  {activeCaption.text}
                </span>
              </div>
            )}

            {/* Motion Brush SVG vrstva */}
            {(leftTab === 'brush' || motionStrokes.length > 0) && (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className={`absolute inset-0 h-full w-full ${
                  leftTab === 'brush' ? 'cursor-crosshair' : 'pointer-events-none'
                }`}
                onMouseDown={(e) => {
                  if (leftTab !== 'brush') return;
                  brushDraftRef.current = getSvgPercent(e);
                }}
                onMouseUp={(e) => {
                  if (leftTab !== 'brush' || !brushDraftRef.current) return;
                  const end = getSvgPercent(e);
                  const dx = Number((end.x - brushDraftRef.current.x).toFixed(1));
                  const dy = Number((end.y - brushDraftRef.current.y).toFixed(1));
                  if (Math.hypot(dx, dy) > 2) {
                    pushHistory();
                    setMotionStrokes((prev) => [
                      ...prev,
                      {
                        id: `mb-${Date.now()}`,
                        x: Number(brushDraftRef.current!.x.toFixed(1)),
                        y: Number(brushDraftRef.current!.y.toFixed(1)),
                        dx,
                        dy,
                        radius: brushRadius,
                        strength: brushStrength,
                      },
                    ]);
                  }
                  brushDraftRef.current = null;
                }}
              >
                <defs>
                  <marker
                    id="mbArrow"
                    markerWidth="6"
                    markerHeight="6"
                    refX="5"
                    refY="3"
                    orient="auto"
                  >
                    <path d="M0,0 L6,3 L0,6 Z" fill="#F59E0B" />
                  </marker>
                </defs>
                {motionStrokes.map((st) => (
                  <g key={st.id}>
                    <circle
                      cx={st.x}
                      cy={st.y}
                      r={st.radius / 3}
                      fill="rgba(245,158,11,0.18)"
                      stroke="rgba(245,158,11,0.65)"
                      strokeWidth="0.6"
                    />
                    <line
                      x1={st.x}
                      y1={st.y}
                      x2={Math.max(0, Math.min(100, st.x + st.dx))}
                      y2={Math.max(0, Math.min(100, st.y + st.dy))}
                      stroke="#F59E0B"
                      strokeWidth="1.2"
                      markerEnd="url(#mbArrow)"
                    />
                  </g>
                ))}
              </svg>
            )}
          </div>

          {/* Ovládání přehrávání */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setCurrentTimeSec(0)}
              title="Na začátek"
              className="rounded border border-zinc-800 bg-[#12151B] p-1.5 text-zinc-300 hover:border-zinc-600"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded bg-amber-500 px-3.5 py-1.5 font-semibold text-zinc-950 hover:bg-amber-400"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
              {isPlaying ? 'Pauza' : 'Přehrát'}
            </button>
            <button
              type="button"
              onClick={() => setLoop((l) => !l)}
              title="Smyčka"
              className={`rounded border p-1.5 ${
                loop
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : 'border-zinc-800 bg-[#12151B] text-zinc-400'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono text-xs tabular-nums text-zinc-300">
              {currentTimeSec.toFixed(1)}s / {totalDurationSec.toFixed(1)}s
            </span>
            <button
              type="button"
              onClick={() => setShowSafeZone((v) => !v)}
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${
                showSafeZone
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                  : 'border-zinc-800 text-zinc-400'
              }`}
            >
              <ShieldCheck className="h-3 w-3" />
              Safe zone
            </button>
          </div>
        </section>

        {/* Pravý inspektor */}
        <aside className="flex shrink-0 flex-col gap-3 overflow-y-auto border-t border-zinc-800/80 bg-[#0F1217] p-4 text-xs lg:w-[270px] lg:border-l lg:border-t-0">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-zinc-100">Inspektor</span>
            <span className="font-mono text-[10px] uppercase text-zinc-500">
              {selectedItem?.track ?? 'projekt'}
            </span>
          </div>

          {selectedClipObj && (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-zinc-400">Název klipu</span>
                <input
                  type="text"
                  value={selectedClipObj.label}
                  onChange={(e) => updateClip(selectedClipObj.id, { label: e.target.value })}
                  className="w-full rounded border border-zinc-800 bg-[#0B0D10] px-2.5 py-1.5 text-zinc-100"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Délka (s)</span>
                  <span className="font-mono text-amber-300">{selectedClipObj.durationSec.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={20}
                  step={0.1}
                  value={selectedClipObj.durationSec}
                  onChange={(e) =>
                    updateClip(selectedClipObj.id, { durationSec: Number(e.target.value) })
                  }
                  className="h-1 w-full accent-amber-500"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Rychlost</span>
                  <span className="font-mono text-amber-300">{selectedClipObj.speed.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={2.5}
                  step={0.05}
                  value={selectedClipObj.speed}
                  onChange={(e) =>
                    updateClip(selectedClipObj.id, { speed: Number(e.target.value) })
                  }
                  className="h-1 w-full accent-amber-500"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-zinc-400">Barevný filtr</span>
                <select
                  value={selectedClipObj.filter}
                  onChange={(e) =>
                    updateClip(selectedClipObj.id, {
                      filter: e.target.value as DreaminaVideoClip['filter'],
                    })
                  }
                  className="w-full rounded border border-zinc-800 bg-[#0B0D10] px-2 py-1.5 text-zinc-100"
                >
                  <option value="none">Bez filtru</option>
                  <option value="cinematic">Filmový (Cinema)</option>
                  <option value="vibrant">Živý (Vibrant)</option>
                  <option value="warm">Teplý (Golden Hour)</option>
                  <option value="vintage">Vintage</option>
                  <option value="bw">Černobílý</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-zinc-400">Přechod</span>
                <select
                  value={selectedClipObj.transition}
                  onChange={(e) =>
                    updateClip(selectedClipObj.id, {
                      transition: e.target.value as DreaminaTransitionType,
                    })
                  }
                  className="w-full rounded border border-zinc-800 bg-[#0B0D10] px-2 py-1.5 text-zinc-100"
                >
                  <option value="cut">Tvrdý střih (Cut)</option>
                  <option value="fade">Prolínání (Fade)</option>
                  <option value="zoom">Zoom Push</option>
                  <option value="slide">Slide</option>
                  <option value="flash">Flash Beat Drop</option>
                </select>
              </label>
              <button
                type="button"
                onClick={() => {
                  selectModel('own-seedance-2.5-pro');
                  setPrompt(selectedClipObj.prompt);
                  setMode('cinema');
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-[11px] font-medium text-zinc-200 hover:border-amber-500/60"
              >
                Otevřít prompt v sekci Kino
              </button>
            </div>
          )}

          {selectedCaptionObj && (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-zinc-400">Text titulku</span>
                <textarea
                  rows={2}
                  value={selectedCaptionObj.text}
                  onChange={(e) => updateCaption(selectedCaptionObj.id, { text: e.target.value })}
                  className="w-full resize-none rounded border border-zinc-800 bg-[#0B0D10] p-2 text-zinc-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-zinc-400">Pozice</span>
                <select
                  value={selectedCaptionObj.position}
                  onChange={(e) =>
                    updateCaption(selectedCaptionObj.id, {
                      position: e.target.value as DreaminaCaptionItem['position'],
                    })
                  }
                  className="w-full rounded border border-zinc-800 bg-[#0B0D10] px-2 py-1.5 text-zinc-100"
                >
                  <option value="bottom">Dole (nad safe-zone)</option>
                  <option value="center">Uprostřed</option>
                  <option value="top">Nahoře</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-zinc-400">Styl</span>
                <select
                  value={selectedCaptionObj.style}
                  onChange={(e) =>
                    updateCaption(selectedCaptionObj.id, {
                      style: e.target.value as DreaminaCaptionItem['style'],
                    })
                  }
                  className="w-full rounded border border-zinc-800 bg-[#0B0D10] px-2 py-1.5 text-zinc-100"
                >
                  <option value="karaoke">Karaoke</option>
                  <option value="bold_pop">Bold Pop</option>
                  <option value="neon_glow">Neon Glow</option>
                  <option value="minimal">Minimal</option>
                </select>
              </label>
            </div>
          )}

          {selectedAudioObj && (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-zinc-400">Název stopy</span>
                <input
                  type="text"
                  value={selectedAudioObj.label}
                  onChange={(e) => updateAudio(selectedAudioObj.id, { label: e.target.value })}
                  className="w-full rounded border border-zinc-800 bg-[#0B0D10] px-2 py-1.5 text-zinc-100"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Hlasitost</span>
                  <span className="font-mono text-amber-300">
                    {Math.round(selectedAudioObj.volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={selectedAudioObj.volume}
                  onChange={(e) =>
                    updateAudio(selectedAudioObj.id, { volume: Number(e.target.value) })
                  }
                  className="h-1 w-full accent-emerald-500"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-zinc-400">BPM stopy</span>
                  <span className="font-mono text-amber-300">{selectedAudioObj.bpm}</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={180}
                  value={selectedAudioObj.bpm}
                  onChange={(e) => {
                    const nextBpm = Number(e.target.value);
                    updateAudio(selectedAudioObj.id, { bpm: nextBpm });
                    setBpm(nextBpm);
                  }}
                  className="h-1 w-full accent-emerald-500"
                />
              </label>
            </div>
          )}

          {/* Rychlý výběr exportního formátu */}
          <div className="mt-auto space-y-1.5 border-t border-zinc-800/80 pt-3">
            <span className="font-semibold text-zinc-300">Exportní preset</span>
            <select
              value={exportPreset}
              onChange={(e) => setExportPreset(e.target.value as DreaminaExportPresetId)}
              className="w-full rounded border border-zinc-800 bg-[#0B0D10] px-2 py-1.5 text-zinc-100"
            >
              {DREAMINA_EXPORT_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.aspectRatio} · {p.fps}fps)
                </option>
              ))}
            </select>
            <p className="text-[10px] leading-relaxed text-zinc-500">
              {activePreset.safeZoneNote}
            </p>
          </div>
        </aside>
      </div>

      {/* Spodní více-stopá časová osa ve stylu CapCut */}
      <DreaminaTimeline
        clips={clips}
        audioTracks={audioTracks}
        captions={captions}
        durationSec={totalDurationSec}
        currentTimeSec={currentTimeSec}
        bpm={bpm}
        selectedItem={selectedItem}
        canUndo={historyPast.length > 0}
        canRedo={historyFuture.length > 0}
        onSeek={setCurrentTimeSec}
        onSelect={setSelectedItem}
        onSplitAtPlayhead={handleSplitAtPlayhead}
        onBeatSync={() => void handleBeatSync()}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onAddVideoClip={() =>
          handleAddClipFromMedia(`Nový klip ${clips.length + 1}`, SHOWCASE_MEDIA.alpine)
        }
        onAddAudioTrack={() => {
          pushHistory();
          const id = `aud-${Date.now()}`;
          setAudioTracks((prev) => [
            ...prev,
            {
              id,
              label: `Hudba / SFX (${bpm} BPM)`,
              kind: 'music',
              startSec: 0,
              durationSec: totalDurationSec,
              volume: 0.75,
              bpm,
              muted: false,
            },
          ]);
          setSelectedItem({ track: 'audio', id });
        }}
        onAddCaption={() => {
          pushHistory();
          const id = `cap-${Date.now()}`;
          setCaptions((prev) => [
            ...prev,
            {
              id,
              text: 'Nový titulek',
              startSec: currentTimeSec,
              endSec: Math.min(totalDurationSec, currentTimeSec + 3),
              style: 'karaoke',
              position: 'bottom',
              color: '#F59E0B',
            },
          ]);
          setSelectedItem({ track: 'caption', id });
        }}
        onToggleMuteAudio={(id) =>
          setAudioTracks((prev) =>
            prev.map((a) => (a.id === id ? { ...a, muted: !a.muted } : a))
          )
        }
        onDeleteSelected={handleDeleteSelected}
      />

      {/* Galerie šablon & remix */}
      <DreaminaTemplatesModal
        open={templatesOpen}
        templates={templates}
        onClose={() => setTemplatesOpen(false)}
        onRemix={(tpl) => void handleRemixTemplate(tpl)}
      />

      {/* Export modal pro Reels / TikTok / Shorts / YouTube */}
      {exportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setExportOpen(false)}
        >
          <div
            className="w-full max-w-lg border border-zinc-800 bg-[#0F1217] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Export pro sociální sítě (bez vodoznaku)
                </h2>
                <p className="text-xs text-zinc-400">
                  Vyberte platformu pro stažení kompletního projektu a Seedance 2.5 PRO konfigurace.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExportOpen(false)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {DREAMINA_EXPORT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setExportPreset(preset.id)}
                  className={`flex w-full items-center justify-between rounded border px-3 py-2.5 text-left text-xs transition-colors ${
                    exportPreset === preset.id
                      ? 'border-amber-500 bg-amber-500/15 text-amber-100'
                      : 'border-zinc-800 bg-[#0B0D10] text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  <div>
                    <div className="font-semibold">{preset.label}</div>
                    <div className="text-[11px] text-zinc-400">{preset.safeZoneNote}</div>
                  </div>
                  <div className="text-right font-mono text-[10px] text-amber-300">
                    <div>{preset.resolution}</div>
                    <div>
                      {preset.fps} fps · {preset.bitrateMbps} Mb/s
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setExportOpen(false)}
                className="rounded border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:text-white"
              >
                Zavřít
              </button>
              <button
                type="button"
                onClick={() => {
                  handleExportProjectJson();
                  setExportOpen(false);
                }}
                className="inline-flex items-center gap-1.5 rounded bg-amber-500 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
              >
                <Download className="h-3.5 w-3.5" />
                Stáhnout balíček ({activePreset.platform})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

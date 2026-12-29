import type { AspectRatio, ModelCategory } from '../config/models.registry.ts';

export type StudioMode =
  | 'cinema'
  | 'dreamina'
  | 'canvas'
  | 'audio'
  | 'lora'
  | 'graph'
  | 'tools'
  | 'api';

export type JobStatus = 'queued' | 'processing' | 'completed' | 'failed';

export type AiToolOrigin = 'open_weight' | 'osint' | 'self_hosted' | 'browser' | 'custom';

export interface CustomAiToolDTO {
  id: string;
  name: string;
  description: string;
  category: string;
  origin: AiToolOrigin;
  license: string;
  endpointUrl: string | null;
  modelRepo: string | null;
  tags: string[];
  runMode: 'local_ollama' | 'local_comfyui' | 'server_osint' | 'browser' | 'custom_api';
  createdAt: string;
}

export type DreaminaExportPresetId =
  | 'tiktok_916'
  | 'reels_916'
  | 'shorts_916'
  | 'youtube_169'
  | 'square_11';

export type DreaminaTransitionType = 'cut' | 'fade' | 'zoom' | 'slide' | 'flash';

export interface DreaminaVideoClip {
  id: string;
  label: string;
  mediaUrl: string;
  startSec: number;
  durationSec: number;
  speed: number;
  volume: number;
  filter: 'none' | 'cinematic' | 'vintage' | 'bw' | 'vibrant' | 'warm';
  transition: DreaminaTransitionType;
  modelId: string;
  prompt: string;
  seed: number;
  beatLocked?: boolean;
}

export interface DreaminaAudioTrack {
  id: string;
  label: string;
  kind: 'music' | 'voiceover' | 'sfx';
  startSec: number;
  durationSec: number;
  volume: number;
  bpm: number;
  muted: boolean;
}

export interface DreaminaCaptionItem {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
  style: 'bold_pop' | 'minimal' | 'neon_glow' | 'karaoke';
  position: 'bottom' | 'center' | 'top';
  color: string;
}

export interface DreaminaMotionStroke {
  id: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  radius: number;
  strength: number;
}

export interface DreaminaAvatarConfig {
  enabled: boolean;
  avatarName: string;
  voiceStyle: string;
  script: string;
  lipSyncStrength: number;
}

export interface DreaminaProjectDTO {
  id: string;
  title: string;
  aspectRatio: AspectRatio;
  exportPreset: DreaminaExportPresetId;
  fps: number;
  durationSec: number;
  bpm: number;
  clips: DreaminaVideoClip[];
  audioTracks: DreaminaAudioTrack[];
  captions: DreaminaCaptionItem[];
  motionStrokes: DreaminaMotionStroke[];
  avatarConfig: DreaminaAvatarConfig;
  thumbnailUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DreaminaTemplateDTO {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string;
  aspectRatio: AspectRatio;
  exportPreset: DreaminaExportPresetId;
  bpm: number;
  durationSec: number;
  thumbnailUrl: string;
  clips: DreaminaVideoClip[];
  audioTracks: DreaminaAudioTrack[];
  captions: DreaminaCaptionItem[];
  remixCount: number;
  isOfficial: boolean;
  authorName: string;
}

export type CustomEndpointTargetType =
  | 'prompt'
  | 'image'
  | 'video'
  | 'audio'
  | 'workflow'
  | 'pipeline';

export type PipelineStepKind = 'text' | 'image' | 'video' | 'audio' | 'upscale';

export interface PipelineStepConfig {
  kind: PipelineStepKind;
  modelId: string;
}

export interface PipelineStepResult {
  kind: PipelineStepKind;
  modelId: string;
  status: 'completed' | 'failed' | 'skipped';
  latencyMs: number;
  outputSummary: string;
  outputUrl: string | null;
}

export interface CustomEndpointDTO {
  id: string;
  slug: string;
  name: string;
  description: string;
  method: 'POST';
  targetType: CustomEndpointTargetType;
  modelId: string;
  promptTemplate: string;
  defaultAspectRatio: AspectRatio;
  pipelineSteps: PipelineStepConfig[];
  enabled: boolean;
  callCount: number;
  lastCalledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PipelineRunDTO {
  id: string;
  name: string;
  inputPrompt: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  steps: PipelineStepResult[];
  totalLatencyMs: number;
  webhookStatus: string;
  createdAt: string;
  completedAt: string | null;
}

export type CameraPresetId =
  | 'static'
  | 'dolly_zoom'
  | 'pan_left'
  | 'pan_right'
  | 'tilt_up'
  | 'orbit_cw'
  | 'bullet_time'
  | 'fpv_drone';

export interface CameraMotionConfig {
  preset: CameraPresetId;
  intensity: number; // 0..100
  pan: number; // -10..10
  tilt: number; // -10..10
  zoom: number; // -10..10
  roll: number; // -10..10
  speed: number; // 0.25..2.0
}

export interface CinemaStylePreset {
  id: string;
  label: string;
  suffix: string;
  aspectRatio: AspectRatio;
}

export interface GenerationJobDTO {
  id: string;
  modelId: string;
  mode: StudioMode;
  category: ModelCategory;
  status: JobStatus;
  progress: number;
  activeNode: string;
  prompt: string;
  negativePrompt: string;
  seed: number;
  aspectRatio: AspectRatio;
  creditCost: number;
  cameraConfig: CameraMotionConfig | null;
  loraId: string | null;
  loraWeight: number;
  params: Record<string, string | number | boolean>;
  outputUrl: string | null;
  comparisonUrl: string | null;
  previewNote: string | null;
  providerUsed: 'comfyui' | 'lmstudio' | 'external_api' | 'simulator';
  errorMessage: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface LoraModelDTO {
  id: string;
  name: string;
  triggerWord: string;
  baseModel: string;
  status: 'queued' | 'training' | 'completed' | 'failed';
  progress: number;
  datasetCount: number;
  steps: number;
  learningRate: number;
  networkDim: number;
  artifactUrl: string | null;
  createdAt: string;
}

export interface CommunityRemixDTO {
  id: string;
  title: string;
  authorName: string;
  modelId: string;
  category: ModelCategory;
  prompt: string;
  negativePrompt: string;
  seed: number;
  aspectRatio: AspectRatio;
  cameraConfig: CameraMotionConfig | null;
  mediaUrl: string;
  comparisonUrl?: string | null;
  remixCount: number;
}

export interface ComfyNode {
  id: string;
  title: string;
  classType: string;
  x: number;
  y: number;
  inputs: Record<string, string | number | boolean | [string, number]>;
}

export interface ServiceHealthSnapshot {
  status: 'ok' | 'degraded';
  comfyui: { reachable: boolean; mode: 'live' | 'simulator'; url: string; latencyMs: number };
  lmstudio: { reachable: boolean; mode: 'live' | 'simulator'; url: string; model: string };
  queue: { queued: number; processing: number; completed: number; failed: number; driver: 'redis' | 'memory' };
  database: { configured: boolean; dialect: 'postgresql' };
  storage: { provider: 'r2' | 's3' | 'local' };
}

export const CAMERA_PRESETS: Array<{
  id: CameraPresetId;
  label: string;
  description: string;
  vector: Pick<CameraMotionConfig, 'pan' | 'tilt' | 'zoom' | 'roll'>;
}> = [
  { id: 'static', label: 'Stativ (pevná)', description: 'Stabilní záběr, pohybuje se jen objekt', vector: { pan: 0, tilt: 0, zoom: 0, roll: 0 } },
  { id: 'dolly_zoom', label: 'Dolly Zoom', description: 'Optický Hitchcock efekt přiblížení', vector: { pan: 0, tilt: 0, zoom: 7, roll: 0 } },
  { id: 'pan_left', label: 'Švenk vlevo', description: 'Plynulý vodorovný pohyb doleva', vector: { pan: -6, tilt: 0, zoom: 0, roll: 0 } },
  { id: 'pan_right', label: 'Švenk vpravo', description: 'Plynulý vodorovný pohyb doprava', vector: { pan: 6, tilt: 0, zoom: 0, roll: 0 } },
  { id: 'tilt_up', label: 'Náklon nahoru', description: 'Svislé odhalení směrem k obloze', vector: { pan: 0, tilt: 6, zoom: 1, roll: 0 } },
  { id: 'orbit_cw', label: '360° Orbit', description: 'Kruhové obkroužení kolem scény', vector: { pan: 8, tilt: 0, zoom: 2, roll: 1 } },
  { id: 'bullet_time', label: 'Bullet Time', description: 'Zpomalený obloukový průlet', vector: { pan: 9, tilt: -2, zoom: 3, roll: -2 } },
  { id: 'fpv_drone', label: 'FPV Dron', description: 'Rychlý dynamický průlet s náklonem', vector: { pan: 4, tilt: -4, zoom: 9, roll: 5 } },
];

export const CINEMA_STYLE_PRESETS: CinemaStylePreset[] = [
  {
    id: 'anamorphic-35',
    label: 'Anamorfní 35mm',
    suffix: 'shot on 35mm anamorphic lens, natural halation, balanced grain, warm shadows, shallow depth of field',
    aspectRatio: '21:9',
  },
  {
    id: 'kodak-2383',
    label: 'Kodak 2383 Film',
    suffix: 'Kodak Vision3 500T film stock, 2383 print emulation, rich tungsten highlights, crisp teal midtones',
    aspectRatio: '16:9',
  },
  {
    id: 'doc-natural',
    label: 'Přirozený dokument',
    suffix: 'handheld documentary realism, available window light, Leica Summilux 35mm, authentic textures',
    aspectRatio: '16:9',
  },
  {
    id: 'commercial-studio',
    label: 'Komerční ateliér',
    suffix: 'macro commercial studio photography, crisp rim softbox lighting, slate surface, sharp metallic focus',
    aspectRatio: '4:3',
  },
  {
    id: 'vertical-reel',
    label: 'Vertikální Reels',
    suffix: 'vertical 9:16 editorial framing, clean subject separation, crisp motion blur, golden hour contrast',
    aspectRatio: '9:16',
  },
];

export const DEFAULT_CAMERA_CONFIG: CameraMotionConfig = {
  preset: 'dolly_zoom',
  intensity: 72,
  pan: 0,
  tilt: 0,
  zoom: 7,
  roll: 0,
  speed: 1.0,
};

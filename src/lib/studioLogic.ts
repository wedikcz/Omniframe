import { z } from 'zod';

export const VideoModelIdSchema = z.enum(['wan-2.2-14b', 'ltx-2.5', 'minimax-h3']);
export const AspectRatioSchema = z.enum(['16:9', '9:16', '1:1']);
export const ShotTypeSchema = z.enum(['Wide', 'Medium', 'Close-up', 'FPV']);
export const CameraMovementSchema = z.enum([
  'Dolly In',
  'Dolly Out',
  'Orbit',
  'Crane',
  'Handheld',
  'Pan',
]);
export const FilmLutSchema = z.enum([
  'Anamorphic 35mm',
  'Kodak 2383',
  'Cyberpunk Neon',
]);
export const AssetCategorySchema = z.enum(['character', 'product', 'location']);
export const MasteringTierSchema = z.enum(['standard_1080p_24fps', 'cinema_4k_60fps']);

export type VideoModelId = z.infer<typeof VideoModelIdSchema>;
export type AspectRatio = z.infer<typeof AspectRatioSchema>;
export type ShotType = z.infer<typeof ShotTypeSchema>;
export type CameraMovementType = z.infer<typeof CameraMovementSchema>;
export type FilmLutPreset = z.infer<typeof FilmLutSchema>;
export type AssetCategory = z.infer<typeof AssetCategorySchema>;
export type MasteringTier = z.infer<typeof MasteringTierSchema>;
export type TargetFps = 24 | 30;

export const SHOT_TYPES: readonly ShotType[] = ['Wide', 'Medium', 'Close-up', 'FPV'];
export const CAMERA_MOVEMENTS: readonly CameraMovementType[] = [
  'Dolly In',
  'Dolly Out',
  'Orbit',
  'Crane',
  'Handheld',
  'Pan',
];
export const FILM_LUTS: readonly FilmLutPreset[] = [
  'Anamorphic 35mm',
  'Kodak 2383',
  'Cyberpunk Neon',
];

export interface CameraRig {
  shotType: ShotType;
  movement: CameraMovementType;
  filmLut: FilmLutPreset;
  motionScale: number;
}

export interface VideoModelSpec {
  id: VideoModelId;
  name: string;
  hfRepo: string;
  tagline: string;
  supportsNativeAudio: boolean;
  creditsPerSecond: number;
  maxDurationSec: number;
  precision: string;
  resolutions: Record<AspectRatio, { width: number; height: number }>;
}

export const VIDEO_MODELS: Record<VideoModelId, VideoModelSpec> = {
  'wan-2.2-14b': {
    id: 'wan-2.2-14b',
    name: 'Wan 2.2 (14B)',
    hfRepo: 'Wan-AI/Wan2.2-T2V-14B-Diffusers',
    tagline: 'Photorealism, complex physics, atmospheric cinematic B-roll',
    supportsNativeAudio: false,
    creditsPerSecond: 4,
    maxDurationSec: 10,
    precision: 'bfloat16 / cpu-offload',
    resolutions: {
      '16:9': { width: 1280, height: 720 },
      '9:16': { width: 720, height: 1280 },
      '1:1': { width: 960, height: 960 },
    },
  },
  'ltx-2.5': {
    id: 'ltx-2.5',
    name: 'LTX-2.5',
    hfRepo: 'Lightricks/LTX-Video-0.9.5',
    tagline: 'Fast iteration with native synchronized dialogue, voiceover, and SFX',
    supportsNativeAudio: true,
    creditsPerSecond: 2,
    maxDurationSec: 12,
    precision: 'fp8 / av-sync',
    resolutions: {
      '16:9': { width: 1280, height: 704 },
      '9:16': { width: 704, height: 1280 },
      '1:1': { width: 896, height: 896 },
    },
  },
  'minimax-h3': {
    id: 'minimax-h3',
    name: 'MiniMax-H3',
    hfRepo: 'MiniMax/MiniMax-H3-Diffusers',
    tagline: 'Dynamic camera trajectories, FPV tracking, high-velocity action',
    supportsNativeAudio: false,
    creditsPerSecond: 5,
    maxDurationSec: 8,
    precision: 'bf16 / motion-rig',
    resolutions: {
      '16:9': { width: 1280, height: 720 },
      '9:16': { width: 720, height: 1280 },
      '1:1': { width: 1024, height: 1024 },
    },
  },
};

export const DirectorSceneInputSchema = z.object({
  sceneIndex: z.number().int().min(0).max(20),
  title: z.string().min(2).max(160),
  visualPrompt: z.string().min(8).max(2000),
  negativePrompt: z
    .string()
    .max(800)
    .default('blurry, distorted anatomy, watermark, flickering, text artifacts'),
  audioPrompt: z.string().max(500).nullable().default(null),
  dialogueText: z.string().max(500).nullable().default(null),
  sfxCue: z.string().max(300).nullable().default(null),
  shotType: ShotTypeSchema.default('Wide'),
  cameraMovement: CameraMovementSchema.default('Dolly In'),
  filmLut: FilmLutSchema.default('Anamorphic 35mm'),
  lightingNotes: z.string().max(240).nullable().default(null),
  modelId: VideoModelIdSchema,
  routingReason: z.string().min(4).max(400),
  durationSec: z.number().min(2).max(12),
  chainToNext: z.boolean().default(true),
});

export const DirectorStoryboardSchema = z.object({
  projectTitle: z.string().min(2).max(180),
  directorSummary: z.string().min(8).max(1500),
  aspectRatio: AspectRatioSchema.default('16:9'),
  targetFps: z.union([z.literal(24), z.literal(30)]).default(24),
  scenes: z.array(DirectorSceneInputSchema).min(1).max(10),
});

export type DirectorSceneInput = z.infer<typeof DirectorSceneInputSchema>;
export type DirectorStoryboard = z.infer<typeof DirectorStoryboardSchema>;

export type SceneStatus =
  | 'pending_approval'
  | 'queued'
  | 'running'
  | 'critic_review'
  | 'retrying'
  | 'completed'
  | 'failed';

export type ProjectStatus =
  | 'awaiting_approval'
  | 'generating'
  | 'stitching'
  | 'mastering_4k'
  | 'completed'
  | 'failed';

export interface ProductionAsset {
  id: string;
  tag: string; // e.g. "@Captain"
  name: string;
  category: AssetCategory;
  descriptor: string;
  imageDataUrl: string;
}

export type WatermarkPosition =
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'center';

export type OutroFontStyle = 'Bricolage Grotesque' | 'Plus Jakarta Sans' | 'JetBrains Mono';

export interface BrandKitConfig {
  watermarkEnabled: boolean;
  watermarkDataUrl: string | null;
  watermarkPosition: WatermarkPosition;
  watermarkOpacity: number; // 0.1 to 1.0
  watermarkScale: number; // 0.06 to 0.35
  safeZonePadding: number; // px
  outroEnabled: boolean;
  outroLogoDataUrl: string | null;
  outroTitle: string;
  outroCredits: string;
  outroFont: OutroFontStyle;
  outroDurationSec: number; // 2 to 8
  outroBgColor: '#0B0D10' | '#000000' | '#091813';
}

export interface DawConfig {
  lipSyncEnabled: boolean;
  autoDuckingEnabled: boolean;
  musicTrackTitle: string;
  muteVideoAudio: boolean;
  muteVoiceover: boolean;
  muteSfx: boolean;
  muteMusic: boolean;
}

export interface StoryboardScene extends DirectorSceneInput {
  id: string;
  creditCost: number;
  status: SceneStatus;
  progress: number;
  seed: number;
  creditState: 'none' | 'held' | 'committed' | 'released';
  initImageDataUrl: string | null;
  lastFrameDataUrl: string | null;
  generatedVideoUrl?: string | null;
  criticScore: number | null;
  criticRetryCount: number;
  criticNote: string | null;
  routerWeights?: Record<'wan_2_2' | 'ltx_2_5' | 'hunyuan_video' | 'mochi_cogvideo', number> | null;
  routerDominantExpert?: 'wan_2_2' | 'ltx_2_5' | 'hunyuan_video' | 'mochi_cogvideo' | null;
  routerTimestep?: number | null;
  errorMessage: string | null;
}

export interface OmniEnginePayload {
  model_id: VideoModelId;
  prompt: string;
  negative_prompt: string;
  init_image: string | null;
  reference_images: Array<{
    tag: string;
    name: string;
    category: AssetCategory;
    descriptor: string;
    image_data_url: string;
  }>;
  camera_rig: {
    shotType: ShotType;
    movement: CameraMovementType;
    filmLut: FilmLutPreset;
    motionScale: number;
  };
  audio_config: {
    enabled: boolean;
    voiceover_text: string | null;
    sfx_prompt: string | null;
    lip_sync: boolean;
    auto_ducking: boolean;
  };
  mastering: {
    resolution: '1080p' | '4K';
    fps: 24 | 30 | 60;
    super_resolution: boolean;
    frame_interpolation: boolean;
  };
  quality_guard: boolean;
  seed: number;
  duration_sec: number;
  aspect_ratio: AspectRatio;
  fallback_adapter: 'fal.ai' | 'replicate' | 'local-synthesizer';
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'director' | 'system';
  content: string;
  providerLabel?: string;
  createdAt: string;
}

export type LedgerEntryType =
  | 'signup_bonus'
  | 'purchase'
  | 'hold'
  | 'commit'
  | 'release';

export interface CreditLedgerEntry {
  id: string;
  entryType: LedgerEntryType;
  amount: number;
  heldDelta: number;
  balanceAfter: number;
  heldAfter: number;
  idempotencyKey: string;
  description: string;
  createdAt: string;
}

export interface WalletState {
  creditBalance: number;
  heldCredits: number;
  committedCredits: number;
  ledger: CreditLedgerEntry[];
}

export function calculateSceneCreditCost(
  modelId: VideoModelId,
  durationSec: number
): number {
  const spec = VIDEO_MODELS[modelId];
  const clamped = Math.max(1, Math.min(spec.maxDurationSec, Math.ceil(durationSec)));
  return Math.max(1, clamped * spec.creditsPerSecond);
}

export function calculateMasteringSurcharge(
  scenes: Array<{ durationSec: number }>,
  masteringTier: MasteringTier
): number {
  if (masteringTier !== 'cinema_4k_60fps') return 0;
  const totalSec = scenes.reduce((sum, s) => sum + Math.max(1, Math.ceil(s.durationSec)), 0);
  // Real-ESRGAN 4K + RIFE 60fps optical flow pass = 2 credits/sec
  return totalSec * 2;
}

export function calculateTotalCredits(
  scenes: Array<{ modelId: VideoModelId; durationSec: number }>,
  masteringTier: MasteringTier = 'standard_1080p_24fps'
): number {
  const sceneSum = scenes.reduce(
    (sum, s) => sum + calculateSceneCreditCost(s.modelId, s.durationSec),
    0
  );
  return sceneSum + calculateMasteringSurcharge(scenes, masteringTier);
}

export function computeMusicGainDb(
  hasActiveVoiceover: boolean,
  autoDuckingEnabled: boolean
): number {
  if (hasActiveVoiceover && autoDuckingEnabled) return -18;
  return 0;
}

export function normalizeAssetTag(rawTag: string): string {
  const cleaned = rawTag.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned) return '@Asset';
  return `@${cleaned}`;
}

export function extractMentionedAssets(
  prompt: string,
  assets: ProductionAsset[]
): ProductionAsset[] {
  if (!assets.length) return [];
  const lower = prompt.toLowerCase();
  return assets.filter((asset) => {
    const tagLower = asset.tag.toLowerCase();
    const bareTag = tagLower.replace(/^@/, '');
    return lower.includes(tagLower) || (bareTag.length >= 3 && lower.includes(`@${bareTag}`));
  });
}

export function buildOmniEnginePayload(params: {
  scene: StoryboardScene;
  aspectRatio: AspectRatio;
  targetFps: TargetFps;
  assets: ProductionAsset[];
  daw: DawConfig;
  masteringTier: MasteringTier;
  qualityGuard: boolean;
}): OmniEnginePayload {
  const { scene, aspectRatio, targetFps, assets, daw, masteringTier, qualityGuard } = params;
  const matchedAssets = extractMentionedAssets(scene.visualPrompt, assets);
  const spec = VIDEO_MODELS[scene.modelId];

  const is4k = masteringTier === 'cinema_4k_60fps';

  return {
    model_id: scene.modelId,
    prompt: scene.visualPrompt,
    negative_prompt: scene.negativePrompt,
    init_image: scene.initImageDataUrl,
    reference_images: matchedAssets.map((a) => ({
      tag: a.tag,
      name: a.name,
      category: a.category,
      descriptor: a.descriptor,
      image_data_url: a.imageDataUrl,
    })),
    camera_rig: {
      shotType: scene.shotType,
      movement: scene.cameraMovement,
      filmLut: scene.filmLut,
      motionScale: scene.cameraMovement === 'Orbit' || scene.shotType === 'FPV' ? 1.35 : 1.1,
    },
    audio_config: {
      enabled: spec.supportsNativeAudio || Boolean(scene.dialogueText || scene.sfxCue),
      voiceover_text: scene.dialogueText,
      sfx_prompt: scene.sfxCue ?? scene.audioPrompt,
      lip_sync: daw.lipSyncEnabled && Boolean(scene.dialogueText),
      auto_ducking: daw.autoDuckingEnabled,
    },
    mastering: {
      resolution: is4k ? '4K' : '1080p',
      fps: is4k ? 60 : targetFps,
      super_resolution: is4k,
      frame_interpolation: is4k,
    },
    quality_guard: qualityGuard,
    seed: scene.seed,
    duration_sec: scene.durationSec,
    aspect_ratio: aspectRatio,
    fallback_adapter: 'fal.ai',
  };
}

export function evaluateVisionCriticPass(params: {
  scene: StoryboardScene;
  attempt: number;
  forceDefectOnFirstAttempt: boolean;
}): {
  passed: boolean;
  score: number;
  correctedPrompt: string;
  note: string;
} {
  const { scene, attempt, forceDefectOnFirstAttempt } = params;
  if (forceDefectOnFirstAttempt && attempt === 1) {
    return {
      passed: false,
      score: 0.61,
      correctedPrompt: `${scene.visualPrompt} [Vision Critic Fix: enforce consistent subject geometry, crisp ${scene.cameraMovement} trajectory, zero frame flicker]`,
      note: 'Artifact/prompt drift detected (0.61). Auto-corrected prompt and triggered 1 retry.',
    };
  }
  return {
    passed: true,
    score: attempt > 1 ? 0.95 : 0.97,
    correctedPrompt: scene.visualPrompt,
    note:
      attempt > 1
        ? 'Self-healed retry passed Vision Critic (0.95 alignment).'
        : 'Passed Vision Critic (0.97 alignment).',
  };
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function createSampleBrandLogoDataUrl(label = 'OMNIFRAME'): string {
  const safeLabel = escapeXml(label);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="56" viewBox="0 0 220 56">
    <rect x="2" y="2" width="216" height="52" rx="10" fill="#0B0D10" fill-opacity="0.88" stroke="#10B981" stroke-width="2"/>
    <circle cx="28" cy="28" r="10" fill="none" stroke="#10B981" stroke-width="2.5"/>
    <circle cx="28" cy="28" r="3.5" fill="#10B981"/>
    <text x="50" y="34" font-family="sans-serif" font-size="16" font-weight="700" letter-spacing="2" fill="#F4F4F5">${safeLabel}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function createSampleAssetSvgDataUrl(
  label: string,
  accentColor: string,
  bgHex: string
): string {
  const safeLabel = escapeXml(label.slice(0, 14));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgHex}"/>
        <stop offset="100%" stop-color="#0B0D10"/>
      </linearGradient>
    </defs>
    <rect width="240" height="160" fill="url(#g)"/>
    <circle cx="120" cy="64" r="30" fill="${accentColor}" fill-opacity="0.22" stroke="${accentColor}" stroke-width="2"/>
    <text x="120" y="70" text-anchor="middle" font-family="monospace" font-size="14" font-weight="700" fill="#F4F4F5">${safeLabel}</text>
    <text x="120" y="132" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#A1A1AA">Production Bible Reference</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function createSyntheticKeyframeDataUrl(
  scene: Pick<StoryboardScene, 'sceneIndex' | 'title' | 'modelId' | 'filmLut'>
): string {
  const accent =
    scene.filmLut === 'Cyberpunk Neon'
      ? '#EC4899'
      : scene.filmLut === 'Kodak 2383'
        ? '#F59E0B'
        : '#10B981';
  const safeTitle = escapeXml(scene.title.slice(0, 28));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">
    <rect width="320" height="180" fill="#0F172A"/>
    <circle cx="220" cy="70" r="65" fill="${accent}" fill-opacity="0.24"/>
    <line x1="0" y1="112" x2="320" y2="112" stroke="#334155" stroke-width="1"/>
    <text x="16" y="28" font-family="monospace" font-size="11" fill="${accent}">LAST FRAME · SCENE 0${scene.sceneIndex + 1}</text>
    <text x="16" y="156" font-family="sans-serif" font-size="13" font-weight="600" fill="#F4F4F5">${safeTitle}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function createDefaultProductionAssets(): ProductionAsset[] {
  return [
    {
      id: 'asset-captain',
      tag: '@Captain',
      name: 'Henrik Solberg',
      category: 'character',
      descriptor:
        'Weathered Nordic maritime captain in matte charcoal foul-weather parka, silver-trimmed beard, calm focus',
      imageDataUrl: createSampleAssetSvgDataUrl('@Captain', '#38BDF8', '#0F2236'),
    },
    {
      id: 'asset-hydrofoil',
      tag: '@Hydrofoil',
      name: 'Valkyrie E-Foil 01',
      category: 'product',
      descriptor:
        'Matte-carbon electric hydrofoil vessel with sharp hydrodynamic blades and emerald LED bow strip',
      imageDataUrl: createSampleAssetSvgDataUrl('@Hydrofoil', '#10B981', '#0B2820'),
    },
  ];
}

export function createDefaultBrandKit(): BrandKitConfig {
  return {
    watermarkEnabled: true,
    watermarkDataUrl: createSampleBrandLogoDataUrl('OMNIFRAME'),
    watermarkPosition: 'top-right',
    watermarkOpacity: 0.78,
    watermarkScale: 0.16,
    safeZonePadding: 24,
    outroEnabled: true,
    outroLogoDataUrl: createSampleBrandLogoDataUrl('OMNIFRAME'),
    outroTitle: 'Directed on OmniFrame AI',
    outroCredits: 'Produced by OmniFrame Studio\nMulti-Model Pipeline: Wan 2.2 · LTX-2.5 · MiniMax-H3',
    outroFont: 'Bricolage Grotesque',
    outroDurationSec: 3,
    outroBgColor: '#0B0D10',
  };
}

export function createDefaultDawConfig(): DawConfig {
  return {
    lipSyncEnabled: true,
    autoDuckingEnabled: true,
    musicTrackTitle: 'Nordic Pulse — Ambient Score (112 BPM)',
    muteVideoAudio: false,
    muteVoiceover: false,
    muteSfx: false,
    muteMusic: false,
  };
}

export function createInitialWallet(startingCredits = 220): WalletState {
  return {
    creditBalance: startingCredits,
    heldCredits: 0,
    committedCredits: 0,
    ledger: [
      {
        id: 'ledger-signup-bonus',
        entryType: 'signup_bonus',
        amount: startingCredits,
        heldDelta: 0,
        balanceAfter: startingCredits,
        heldAfter: 0,
        idempotencyKey: 'signup_bonus:local_studio',
        description: 'Initial OmniFrame Studio allocation',
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

export function holdCreditsForAmount(
  wallet: WalletState,
  amount: number,
  idempotencyKey: string,
  description: string
): WalletState {
  if (amount <= 0) {
    throw new Error('Hold amount must be greater than zero.');
  }
  const existing = wallet.ledger.find((e) => e.idempotencyKey === idempotencyKey);
  if (existing) return wallet;
  if (wallet.creditBalance < amount) {
    throw new Error(
      `Insufficient credits: ${wallet.creditBalance} available, ${amount} required.`
    );
  }

  const nextBalance = wallet.creditBalance - amount;
  const nextHeld = wallet.heldCredits + amount;

  return {
    ...wallet,
    creditBalance: nextBalance,
    heldCredits: nextHeld,
    ledger: [
      {
        id: `ledger-${idempotencyKey}`,
        entryType: 'hold',
        amount: -amount,
        heldDelta: amount,
        balanceAfter: nextBalance,
        heldAfter: nextHeld,
        idempotencyKey,
        description,
        createdAt: new Date().toISOString(),
      },
      ...wallet.ledger,
    ],
  };
}

export function commitHeldCredits(
  wallet: WalletState,
  amount: number,
  idempotencyKey: string,
  description: string
): WalletState {
  if (amount <= 0) {
    throw new Error('Commit amount must be greater than zero.');
  }
  const existing = wallet.ledger.find((e) => e.idempotencyKey === idempotencyKey);
  if (existing) return wallet;
  if (wallet.heldCredits < amount) {
    throw new Error(
      `Ledger integrity error: held ${wallet.heldCredits} < commit ${amount}.`
    );
  }

  const nextHeld = wallet.heldCredits - amount;

  return {
    ...wallet,
    heldCredits: nextHeld,
    committedCredits: wallet.committedCredits + amount,
    ledger: [
      {
        id: `ledger-${idempotencyKey}`,
        entryType: 'commit',
        amount: 0,
        heldDelta: -amount,
        balanceAfter: wallet.creditBalance,
        heldAfter: nextHeld,
        idempotencyKey,
        description,
        createdAt: new Date().toISOString(),
      },
      ...wallet.ledger,
    ],
  };
}

export function releaseHeldCredits(
  wallet: WalletState,
  amount: number,
  idempotencyKey: string,
  description: string
): WalletState {
  if (amount <= 0) {
    throw new Error('Release amount must be greater than zero.');
  }
  const existing = wallet.ledger.find((e) => e.idempotencyKey === idempotencyKey);
  if (existing) return wallet;
  if (wallet.heldCredits < amount) {
    throw new Error(
      `Ledger integrity error: held ${wallet.heldCredits} < release ${amount}.`
    );
  }

  const nextBalance = wallet.creditBalance + amount;
  const nextHeld = wallet.heldCredits - amount;

  return {
    ...wallet,
    creditBalance: nextBalance,
    heldCredits: nextHeld,
    ledger: [
      {
        id: `ledger-${idempotencyKey}`,
        entryType: 'release',
        amount,
        heldDelta: -amount,
        balanceAfter: nextBalance,
        heldAfter: nextHeld,
        idempotencyKey,
        description,
        createdAt: new Date().toISOString(),
      },
      ...wallet.ledger,
    ],
  };
}

export function topUpCredits(
  wallet: WalletState,
  amount: number,
  idempotencyKey: string,
  description: string
): WalletState {
  if (amount <= 0) {
    throw new Error('Top-up amount must be positive.');
  }
  const existing = wallet.ledger.find((e) => e.idempotencyKey === idempotencyKey);
  if (existing) return wallet;

  const nextBalance = wallet.creditBalance + amount;

  return {
    ...wallet,
    creditBalance: nextBalance,
    ledger: [
      {
        id: `ledger-${idempotencyKey}`,
        entryType: 'purchase',
        amount,
        heldDelta: 0,
        balanceAfter: nextBalance,
        heldAfter: wallet.heldCredits,
        idempotencyKey,
        description,
        createdAt: new Date().toISOString(),
      },
      ...wallet.ledger,
    ],
  };
}

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

export function hydrateStoryboardScenes(
  storyboard: DirectorStoryboard
): StoryboardScene[] {
  return storyboard.scenes.map((scene, index) => {
    const durationSec = Math.max(
      2,
      Math.min(VIDEO_MODELS[scene.modelId].maxDurationSec, Math.round(scene.durationSec))
    );
    return {
      ...scene,
      sceneIndex: index,
      durationSec,
      id: `scene-${index + 1}-${Math.abs(hashString(scene.title + index)).toString(36)}`,
      creditCost: calculateSceneCreditCost(scene.modelId, durationSec),
      status: 'pending_approval',
      progress: 0,
      seed: 100_000 + Math.abs(hashString(`${scene.visualPrompt}:${index}`)) % 899_999,
      creditState: 'none',
      initImageDataUrl: null,
      lastFrameDataUrl: null,
      generatedVideoUrl: null,
      criticScore: null,
      criticRetryCount: 0,
      criticNote: null,
      errorMessage: null,
    };
  });
}

export function synthesizeStoryboardFallback(
  prompt: string,
  aspectRatio: AspectRatio,
  targetFps: TargetFps,
  assets: ProductionAsset[] = []
): DirectorStoryboard {
  const cleanPrompt = prompt.trim();
  const titleWords = cleanPrompt
    .replace(/[^\w\s-]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 5)
    .join(' ');
  const projectTitle = titleWords ? `${titleWords} — Cut 01` : 'OmniFrame Production Cut';

  const mentioned = extractMentionedAssets(cleanPrompt, assets);
  const firstMentionTag = mentioned[0]?.tag ?? assets[0]?.tag ?? '';
  const secondMentionTag = mentioned[1]?.tag ?? assets[1]?.tag ?? firstMentionTag;
  const tagNote1 = firstMentionTag ? ` featuring ${firstMentionTag}` : '';
  const tagNote2 = secondMentionTag ? ` focused on ${secondMentionTag}` : '';

  const isCyber = /cyber|neon|tokyo|alley|night/i.test(cleanPrompt);
  const lut: FilmLutPreset = isCyber ? 'Cyberpunk Neon' : 'Anamorphic 35mm';

  const scenes: DirectorSceneInput[] = [
    {
      sceneIndex: 0,
      title: 'Establishing Atmosphere & World',
      visualPrompt: `Wide cinematic establishing shot${tagNote1}: ${cleanPrompt}. Volumetric mist, realistic water/light physics, subtle atmospheric depth.`,
      negativePrompt: 'blurry, oversaturated, CGI plastic look, watermark, text overlay',
      audioPrompt: 'Low ambient swell and distant wind',
      dialogueText: null,
      sfxCue: 'Subtle wind ambience and distant horizon hum',
      shotType: 'Wide',
      cameraMovement: 'Crane',
      filmLut: lut,
      lightingNotes: 'Twilight key light with volumetric haze',
      modelId: 'wan-2.2-14b',
      routingReason:
        'Wan 2.2 (14B) selected for photorealistic world-building and environmental physics.',
      durationSec: 4,
      chainToNext: true,
    },
    {
      sceneIndex: 1,
      title: 'Dynamic FPV Tracking Sequence',
      visualPrompt: `High-velocity tracking sequence${tagNote2} continuing "${cleanPrompt}". Crisp foreground parallax and responsive motion reflections.`,
      negativePrompt: 'static frame, frame skipping, muddy contrast, distortion',
      audioPrompt: null,
      dialogueText: null,
      sfxCue: 'Kinetic whoosh and aerodynamic rush',
      shotType: 'FPV',
      cameraMovement: 'Orbit',
      filmLut: lut,
      lightingNotes: 'High-contrast rim lighting accentuating subject speed',
      modelId: 'minimax-h3',
      routingReason:
        'MiniMax-H3 selected for aggressive 3D camera choreography and orbital tracking.',
      durationSec: 4,
      chainToNext: true,
    },
    {
      sceneIndex: 2,
      title: 'Narrated Hero Close-Up & Lip-Sync',
      visualPrompt: `Intimate close-up${tagNote1} resolving "${cleanPrompt}". Expressive micro-details, natural eye-line framing, shallow depth of field.`,
      negativePrompt: 'lip-sync drift, stiff pose, harsh artifacts, watermark',
      audioPrompt: 'Warm cinematic underscore with crisp room tone',
      dialogueText: 'Every frame aligns into one coherent vision.',
      sfxCue: 'Subtle cockpit/room foley and breath presence',
      shotType: 'Close-up',
      cameraMovement: 'Dolly In',
      filmLut: isCyber ? 'Cyberpunk Neon' : 'Kodak 2383',
      lightingNotes: 'Soft diffused key with warm practical highlights',
      modelId: 'ltx-2.5',
      routingReason:
        'LTX-2.5 selected for native synchronized voiceover, lip-sync, and foley SFX.',
      durationSec: 5,
      chainToNext: true,
    },
    {
      sceneIndex: 3,
      title: 'Closing Horizon Resolve',
      visualPrompt: `Controlled pull-back master shot${tagNote2} concluding "${cleanPrompt}". Balanced composition fading cleanly toward the horizon.`,
      negativePrompt: 'abrupt cut, visual noise, watermark, distorted geometry',
      audioPrompt: 'Resolving warm synth chord fade',
      dialogueText: null,
      sfxCue: 'Gentle atmospheric fade-out',
      shotType: 'Wide',
      cameraMovement: 'Dolly Out',
      filmLut: lut,
      lightingNotes: 'Balanced twilight fill into deep shadows',
      modelId: 'wan-2.2-14b',
      routingReason:
        'Wan 2.2 (14B) maintains temporal stability for final wide resolve.',
      durationSec: 4,
      chainToNext: false,
    },
  ];

  return {
    projectTitle,
    directorSummary: `Decomposed "${cleanPrompt.slice(0, 85)}${cleanPrompt.length > 85 ? '...' : ''}" into 4 OmniEngine shots with Production Bible asset locking, 3D camera rig presets, and Seamless Continuity chaining.`,
    aspectRatio,
    targetFps,
    scenes,
  };
}

export function createInitialDemoStoryboard(): DirectorStoryboard {
  return {
    projectTitle: 'Nordic Hydrofoil — Launch Film',
    directorSummary:
      '4-scene commercial cut combining Wan 2.2 (14B) water physics, MiniMax-H3 FPV orbital tracking, and LTX-2.5 synchronized @Captain voiceover with Seamless Continuity.',
    aspectRatio: '16:9',
    targetFps: 24,
    scenes: [
      {
        sceneIndex: 0,
        title: 'Fjord Dawn Horizon',
        visualPrompt:
          'Wide 35mm anamorphic aerial view over dark glass-calm Norwegian fjord waters at dawn, mist drifting across steep basalt cliffs as @Hydrofoil emerges silently from fog.',
        negativePrompt: 'blurry, cartoon, watermark, oversaturated',
        audioPrompt: 'Subtle Nordic wind and distant water lap',
        dialogueText: null,
        sfxCue: 'Low fjord wind ambience',
        shotType: 'Wide',
        cameraMovement: 'Crane',
        filmLut: 'Anamorphic 35mm',
        lightingNotes: 'Cool Nordic dawn with silver specular water reflections',
        modelId: 'wan-2.2-14b',
        routingReason: 'Wan 2.2 (14B) handles water surface refraction and fog volumetrics.',
        durationSec: 4,
        chainToNext: true,
      },
      {
        sceneIndex: 1,
        title: 'FPV Hydrofoil Foil-Lift',
        visualPrompt:
          'High-speed low-altitude tracking shot skimming millimeters above slate-blue water as @Hydrofoil lifts cleanly onto its carbon blades, crisp spray droplets catching sunrise light.',
        negativePrompt: 'jitter, warped hull, low framerate, watermark',
        audioPrompt: 'Hydrofoil blade slice and water spray',
        dialogueText: null,
        sfxCue: 'High-speed water spray and foil hydro-hum',
        shotType: 'FPV',
        cameraMovement: 'Orbit',
        filmLut: 'Anamorphic 35mm',
        lightingNotes: 'Backlit water spray with sharp golden rim light',
        modelId: 'minimax-h3',
        routingReason: 'MiniMax-H3 delivers dynamic FPV orbital trajectory without smear.',
        durationSec: 4,
        chainToNext: true,
      },
      {
        sceneIndex: 2,
        title: 'Helm Telemetry & Voiceover',
        visualPrompt:
          'Close-up inside minimalist glass cockpit with @Captain at the helm resting a hand on anodized throttle control, ocean horizon reflected across curved glass display.',
        negativePrompt: 'blurry hands, lip-sync drift, harsh flash',
        audioPrompt: 'Crisp cabin wind hush, subtle electric turbine hum',
        dialogueText: 'Zero wake. Pure electric lift across open water.',
        sfxCue: 'Cabin glass resonance and electric turbine purr',
        shotType: 'Close-up',
        cameraMovement: 'Dolly In',
        filmLut: 'Kodak 2383',
        lightingNotes: 'Soft diffused cockpit bounce with warm instrument highlights',
        modelId: 'ltx-2.5',
        routingReason: 'LTX-2.5 synthesizes native synchronized @Captain dialogue and cabin SFX.',
        durationSec: 5,
        chainToNext: true,
      },
      {
        sceneIndex: 3,
        title: 'Open Sea Silhouette',
        visualPrompt:
          'Pull-back telephoto silhouette of @Hydrofoil carving an effortless arc toward distant sunlit archipelagos as morning mist clears.',
        negativePrompt: 'abrupt fade, compression noise, watermark',
        audioPrompt: 'Resolving warm ambient pad',
        dialogueText: null,
        sfxCue: 'Soft distant surf fade-out',
        shotType: 'Wide',
        cameraMovement: 'Dolly Out',
        filmLut: 'Anamorphic 35mm',
        lightingNotes: 'Long morning shadows with balanced atmospheric haze',
        modelId: 'wan-2.2-14b',
        routingReason: 'Wan 2.2 (14B) maintains temporal stability for final wide resolve.',
        durationSec: 4,
        chainToNext: false,
      },
    ],
  };
}

import { create } from 'zustand';
import {
  calculateMasteringSurcharge,
  calculateSceneCreditCost,
  calculateTotalCredits,
  commitHeldCredits,
  createDefaultBrandKit,
  createDefaultDawConfig,
  createDefaultProductionAssets,
  createInitialDemoStoryboard,
  createInitialWallet,
  createSampleAssetSvgDataUrl,
  createSyntheticKeyframeDataUrl,
  evaluateVisionCriticPass,
  holdCreditsForAmount,
  hydrateStoryboardScenes,
  normalizeAssetTag,
  releaseHeldCredits,
  topUpCredits,
  type AspectRatio,
  type AssetCategory,
  type BrandKitConfig,
  type ChatTurn,
  type DawConfig,
  type DirectorStoryboard,
  type MasteringTier,
  type ProductionAsset,
  type ProjectStatus,
  type StoryboardScene,
  type TargetFps,
  type VideoModelId,
  type WalletState,
  buildOmniEnginePayload,
} from '../lib/studioLogic';
import {
  createDefaultEngineSettings,
  type EngineSettingsConfig,
} from '../lib/engineAdapters';
import {
  DEFAULT_TIES_PRESETS,
  computeRouterWeights,
  type OmniExpertId,
  type SafeTensorsExportSummary,
  type TiesPreset,
} from '../lib/omniModelLogic';

export type AppRoute = 'studio' | 'models' | 'ledger';
export type WorkspaceTab =
  | 'storyboard'
  | 'assets'
  | 'brandkit'
  | 'architecture'
  | 'pipeline'
  | 'timeline';

export interface ActiveRouterTelemetry {
  sceneIndex: number;
  sceneTitle: string;
  timestep: number;
  weights: Record<OmniExpertId, number>;
  dominantExpert: OmniExpertId;
  weightSum: number;
  source: string;
}

interface StudioStore {
  route: AppRoute;
  workspaceTab: WorkspaceTab;
  projectId: string;
  projectTitle: string;
  directorSummary: string;
  aspectRatio: AspectRatio;
  targetFps: TargetFps;
  projectStatus: ProjectStatus;
  scenes: StoryboardScene[];
  messages: ChatTurn[];
  wallet: WalletState;
  brandKit: BrandKitConfig;
  productionAssets: ProductionAsset[];
  daw: DawConfig;
  masteringTier: MasteringTier;
  qualityGuardEnabled: boolean;
  engineSettings: EngineSettingsConfig;
  engineSettingsOpen: boolean;
  engineSettingsTab: 'compute' | 'ties';
  architectureModalOpen: boolean;
  tiesPresets: TiesPreset[];
  activeTiesPresetId: string;
  tiesAlphas: [number, number, number, number];
  tiesDensity: number;
  lastSafeTensorsExport: SafeTensorsExportSummary | null;
  activeRouterTelemetry: ActiveRouterTelemetry | null;
  simulateCriticDefectOnScene1: boolean;
  simulateFailureOnScene2: boolean;
  isGeneratingScript: boolean;
  isExecutingPipeline: boolean;
  directorError: string | null;
  pipelineError: string | null;

  setRoute: (route: AppRoute) => void;
  setWorkspaceTab: (tab: WorkspaceTab) => void;
  setAspectRatio: (ratio: AspectRatio) => void;
  setTargetFps: (fps: TargetFps) => void;
  setMasteringTier: (tier: MasteringTier) => void;
  setQualityGuardEnabled: (v: boolean) => void;
  setEngineSettingsOpen: (open: boolean, tab?: 'compute' | 'ties') => void;
  setEngineSettingsTab: (tab: 'compute' | 'ties') => void;
  setArchitectureModalOpen: (open: boolean) => void;
  updateEngineSettings: (patch: Partial<EngineSettingsConfig>) => void;
  selectTiesPreset: (presetId: string) => void;
  updateTiesParams: (patch: {
    alphas?: [number, number, number, number];
    density?: number;
  }) => void;
  saveCustomTiesPreset: (name: string) => void;
  deleteCustomTiesPreset: (presetId: string) => void;
  setLastSafeTensorsExport: (summary: SafeTensorsExportSummary | null) => void;
  setSimulateCriticDefectOnScene1: (v: boolean) => void;
  setSimulateFailureOnScene2: (v: boolean) => void;

  updateBrandKit: (patch: Partial<BrandKitConfig>) => void;
  updateDaw: (patch: Partial<DawConfig>) => void;
  addProductionAsset: (asset: {
    tag: string;
    name: string;
    category: AssetCategory;
    descriptor: string;
    imageDataUrl?: string;
  }) => void;
  removeProductionAsset: (id: string) => void;

  submitDirectorPrompt: (prompt: string) => Promise<void>;
  updateScene: (sceneId: string, patch: Partial<StoryboardScene>) => void;
  addBlankScene: () => void;
  removeScene: (sceneId: string) => void;
  approveAndExecute: () => Promise<void>;
  topUp: (credits: number, packName: string) => void;
  resetProject: () => void;
}

const STORAGE_KEY = 'omniframe_studio_state_v2';

function buildInitialState() {
  const demo = createInitialDemoStoryboard();
  const scenes = hydrateStoryboardScenes(demo);
  return {
    projectId: 'proj-nordic-hydrofoil',
    projectTitle: demo.projectTitle,
    directorSummary: demo.directorSummary,
    aspectRatio: demo.aspectRatio,
    targetFps: demo.targetFps,
    projectStatus: 'awaiting_approval' as ProjectStatus,
    scenes,
    messages: [
      {
        id: 'msg-demo-user',
        role: 'user',
        content:
          'Create a 17-second launch film for @Hydrofoil piloted by @Captain gliding across misty fjords with dynamic drone shots and calm captain voiceover.',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'msg-demo-director',
        role: 'director',
        content: demo.directorSummary,
        providerLabel: 'OmniFrame Director',
        createdAt: new Date().toISOString(),
      },
    ] as ChatTurn[],
    wallet: createInitialWallet(220),
    brandKit: createDefaultBrandKit(),
    productionAssets: createDefaultProductionAssets(),
    daw: createDefaultDawConfig(),
    masteringTier: 'standard_1080p_24fps' as MasteringTier,
    qualityGuardEnabled: true,
    engineSettings: createDefaultEngineSettings(),
    tiesPresets: [...DEFAULT_TIES_PRESETS],
    activeTiesPresetId: DEFAULT_TIES_PRESETS[0].id,
    tiesAlphas: [...DEFAULT_TIES_PRESETS[0].alphas] as [number, number, number, number],
    tiesDensity: DEFAULT_TIES_PRESETS[0].density,
  };
}

function loadPersistedState() {
  if (typeof window === 'undefined') return buildInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildInitialState();
    const parsed = JSON.parse(raw) as Partial<ReturnType<typeof buildInitialState>>;
    if (!Array.isArray(parsed.scenes) || !parsed.wallet || !parsed.brandKit) {
      return buildInitialState();
    }
    const base = buildInitialState();
    const isTransientStatus =
      parsed.projectStatus === 'generating' ||
      parsed.projectStatus === 'stitching' ||
      parsed.projectStatus === 'mastering_4k';

    let restoredWallet = parsed.wallet;
    let restoredScenes = parsed.scenes;
    let restoredStatus = parsed.projectStatus ?? base.projectStatus;

    if (isTransientStatus) {
      if (restoredWallet.heldCredits > 0) {
        restoredWallet = releaseHeldCredits(
          restoredWallet,
          restoredWallet.heldCredits,
          `recover:${Date.now().toString(36)}`,
          'Released held credits after interrupted browser session'
        );
      }
      restoredScenes = restoredScenes.map((s) =>
        s.status === 'completed'
          ? s
          : {
              ...s,
              status: 'pending_approval',
              progress: 0,
              creditState: s.creditState === 'committed' ? 'committed' : 'none',
            }
      );
      restoredStatus = 'awaiting_approval';
    }

    return {
      ...base,
      ...parsed,
      projectStatus: restoredStatus,
      scenes: restoredScenes,
      wallet: restoredWallet,
      engineSettings: parsed.engineSettings ?? base.engineSettings,
      tiesPresets:
        Array.isArray(parsed.tiesPresets) && parsed.tiesPresets.length > 0
          ? parsed.tiesPresets
          : base.tiesPresets,
      activeTiesPresetId: parsed.activeTiesPresetId ?? base.activeTiesPresetId,
      tiesAlphas:
        Array.isArray(parsed.tiesAlphas) && parsed.tiesAlphas.length === 4
          ? (parsed.tiesAlphas as [number, number, number, number])
          : base.tiesAlphas,
      tiesDensity:
        typeof parsed.tiesDensity === 'number' ? parsed.tiesDensity : base.tiesDensity,
    };
  } catch {
    return buildInitialState();
  }
}

function persistSnapshot(state: ReturnType<typeof buildInitialState>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota overflow
  }
}

let activeExecutionToken = 0;

function extractSnapshot(s: StudioStore): ReturnType<typeof buildInitialState> {
  return {
    projectId: s.projectId,
    projectTitle: s.projectTitle,
    directorSummary: s.directorSummary,
    aspectRatio: s.aspectRatio,
    targetFps: s.targetFps,
    projectStatus: s.projectStatus,
    scenes: s.scenes,
    messages: s.messages,
    wallet: s.wallet,
    brandKit: s.brandKit,
    productionAssets: s.productionAssets,
    daw: s.daw,
    masteringTier: s.masteringTier,
    qualityGuardEnabled: s.qualityGuardEnabled,
    engineSettings: s.engineSettings,
    tiesPresets: s.tiesPresets,
    activeTiesPresetId: s.activeTiesPresetId,
    tiesAlphas: s.tiesAlphas,
    tiesDensity: s.tiesDensity,
  };
}

export const useStudioStore = create<StudioStore>((set, get) => {
  const initial = loadPersistedState();

  return {
    route: 'studio',
    workspaceTab:
      initial.projectStatus === 'completed'
        ? 'timeline'
        : initial.projectStatus === 'generating' ||
            initial.projectStatus === 'stitching' ||
            initial.projectStatus === 'mastering_4k'
          ? 'pipeline'
          : 'storyboard',
    ...initial,
    engineSettingsOpen: false,
    engineSettingsTab: 'compute',
    architectureModalOpen: false,
    lastSafeTensorsExport: null,
    activeRouterTelemetry: null,
    simulateCriticDefectOnScene1: false,
    simulateFailureOnScene2: false,
    isGeneratingScript: false,
    isExecutingPipeline: false,
    directorError: null,
    pipelineError: null,

    setRoute: (route) => set({ route }),
    setWorkspaceTab: (workspaceTab) => set({ workspaceTab }),
    setAspectRatio: (aspectRatio) => set({ aspectRatio }),
    setTargetFps: (targetFps) => set({ targetFps }),
    setMasteringTier: (masteringTier) => {
      set({ masteringTier });
      persistSnapshot(extractSnapshot(get()));
    },
    setQualityGuardEnabled: (qualityGuardEnabled) => {
      set({ qualityGuardEnabled });
      persistSnapshot(extractSnapshot(get()));
    },
    setEngineSettingsOpen: (engineSettingsOpen, tab) =>
      set((s) => ({
        engineSettingsOpen,
        engineSettingsTab: tab ?? s.engineSettingsTab,
      })),
    setEngineSettingsTab: (engineSettingsTab) => set({ engineSettingsTab }),
    setArchitectureModalOpen: (architectureModalOpen) => set({ architectureModalOpen }),
    updateEngineSettings: (patch) => {
      set((s) => ({ engineSettings: { ...s.engineSettings, ...patch } }));
      persistSnapshot(extractSnapshot(get()));
    },
    selectTiesPreset: (presetId) => {
      const preset = get().tiesPresets.find((p) => p.id === presetId);
      if (!preset) return;
      set({
        activeTiesPresetId: preset.id,
        tiesAlphas: [...preset.alphas] as [number, number, number, number],
        tiesDensity: preset.density,
      });
      persistSnapshot(extractSnapshot(get()));
    },
    updateTiesParams: (patch) => {
      set((s) => ({
        tiesAlphas: patch.alphas ?? s.tiesAlphas,
        tiesDensity: patch.density ?? s.tiesDensity,
      }));
      persistSnapshot(extractSnapshot(get()));
    },
    saveCustomTiesPreset: (rawName) => {
      const name = rawName.trim();
      if (!name) return;
      const { tiesAlphas, tiesDensity, tiesPresets } = get();
      const customId = `preset-custom-${Date.now().toString(36)}`;
      const newPreset: TiesPreset = {
        id: customId,
        name,
        description: `Custom α [${tiesAlphas.map((a) => a.toFixed(2)).join(', ')}] · density ${tiesDensity.toFixed(2)}`,
        alphas: [...tiesAlphas] as [number, number, number, number],
        density: tiesDensity,
        builtIn: false,
      };
      set({
        tiesPresets: [...tiesPresets, newPreset],
        activeTiesPresetId: customId,
      });
      persistSnapshot(extractSnapshot(get()));
    },
    deleteCustomTiesPreset: (presetId) => {
      const target = get().tiesPresets.find((p) => p.id === presetId);
      if (!target || target.builtIn) return;
      const remaining = get().tiesPresets.filter((p) => p.id !== presetId);
      const fallback = remaining[0] ?? DEFAULT_TIES_PRESETS[0];
      const nextActive =
        get().activeTiesPresetId === presetId ? fallback.id : get().activeTiesPresetId;
      set({
        tiesPresets: remaining,
        activeTiesPresetId: nextActive,
        tiesAlphas:
          get().activeTiesPresetId === presetId
            ? ([...fallback.alphas] as [number, number, number, number])
            : get().tiesAlphas,
        tiesDensity:
          get().activeTiesPresetId === presetId ? fallback.density : get().tiesDensity,
      });
      persistSnapshot(extractSnapshot(get()));
    },
    setLastSafeTensorsExport: (lastSafeTensorsExport) =>
      set({ lastSafeTensorsExport }),
    setSimulateCriticDefectOnScene1: (simulateCriticDefectOnScene1) =>
      set({ simulateCriticDefectOnScene1 }),
    setSimulateFailureOnScene2: (simulateFailureOnScene2) =>
      set({ simulateFailureOnScene2 }),

    updateBrandKit: (patch) => {
      set((s) => ({ brandKit: { ...s.brandKit, ...patch } }));
      persistSnapshot(extractSnapshot(get()));
    },

    updateDaw: (patch) => {
      set((s) => ({ daw: { ...s.daw, ...patch } }));
      persistSnapshot(extractSnapshot(get()));
    },

    addProductionAsset: (input) => {
      const tag = normalizeAssetTag(input.tag);
      const existingIdx = get().productionAssets.findIndex(
        (a) => a.tag.toLowerCase() === tag.toLowerCase()
      );
      const imageDataUrl =
        input.imageDataUrl ||
        createSampleAssetSvgDataUrl(
          tag,
          input.category === 'character'
            ? '#38BDF8'
            : input.category === 'product'
              ? '#10B981'
              : '#F59E0B',
          '#111827'
        );

      const newAsset: ProductionAsset = {
        id: `asset-${Date.now().toString(36)}`,
        tag,
        name: input.name.trim() || tag.slice(1),
        category: input.category,
        descriptor: input.descriptor.trim(),
        imageDataUrl,
      };

      const nextAssets =
        existingIdx >= 0
          ? get().productionAssets.map((a, i) => (i === existingIdx ? newAsset : a))
          : [...get().productionAssets, newAsset];

      set({ productionAssets: nextAssets });
      persistSnapshot(extractSnapshot(get()));
    },

    removeProductionAsset: (id) => {
      set((s) => ({
        productionAssets: s.productionAssets.filter((a) => a.id !== id),
      }));
      persistSnapshot(extractSnapshot(get()));
    },

    submitDirectorPrompt: async (prompt) => {
      const trimmed = prompt.trim();
      if (!trimmed) return;

      const { aspectRatio, targetFps, messages, productionAssets } = get();
      const userTurn: ChatTurn = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: trimmed,
        createdAt: new Date().toISOString(),
      };

      set({
        isGeneratingScript: true,
        directorError: null,
        route: 'studio',
        messages: [...messages, userTurn],
      });

      try {
        const res = await fetch('/api/director', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: trimmed,
            aspectRatio,
            targetFps,
            productionAssets,
          }),
        });

        const payload = (await res.json()) as {
          storyboard?: DirectorStoryboard;
          providerLabel?: string;
          error?: string;
        };

        if (!res.ok || !payload.storyboard) {
          throw new Error(payload.error ?? 'Failed to generate storyboard script');
        }

        const hydratedScenes = hydrateStoryboardScenes(payload.storyboard);
        const directorTurn: ChatTurn = {
          id: `dir-${Date.now()}`,
          role: 'director',
          content: payload.storyboard.directorSummary,
          providerLabel: payload.providerLabel ?? 'OmniEngine Director',
          createdAt: new Date().toISOString(),
        };

        set({
          projectId: `proj-${Date.now().toString(36)}`,
          projectTitle: payload.storyboard.projectTitle,
          directorSummary: payload.storyboard.directorSummary,
          aspectRatio: payload.storyboard.aspectRatio,
          targetFps: payload.storyboard.targetFps,
          projectStatus: 'awaiting_approval',
          scenes: hydratedScenes,
          messages: [...get().messages, directorTurn],
          workspaceTab: 'storyboard',
          pipelineError: null,
          isGeneratingScript: false,
        });
        persistSnapshot(extractSnapshot(get()));
      } catch (err) {
        set({
          directorError:
            err instanceof Error ? err.message : 'Director request failed',
          isGeneratingScript: false,
        });
      }
    },

    updateScene: (sceneId, patch) => {
      const state = get();
      if (state.isExecutingPipeline) return;

      const updatedScenes = state.scenes.map((scene) => {
        if (scene.id !== sceneId) return scene;
        const nextModelId: VideoModelId = patch.modelId ?? scene.modelId;
        const nextDuration = patch.durationSec ?? scene.durationSec;
        return {
          ...scene,
          ...patch,
          creditCost: calculateSceneCreditCost(nextModelId, nextDuration),
        };
      });

      set({ scenes: updatedScenes, projectStatus: 'awaiting_approval' });
      persistSnapshot(extractSnapshot(get()));
    },

    addBlankScene: () => {
      const state = get();
      if (state.isExecutingPipeline || state.scenes.length >= 10) return;
      const nextIndex = state.scenes.length;
      const newScene: StoryboardScene = {
        id: `scene-custom-${Date.now().toString(36)}`,
        sceneIndex: nextIndex,
        title: `Scene ${nextIndex + 1} Cutaway`,
        visualPrompt:
          'Atmospheric detail shot reinforcing visual continuity with crisp 35mm depth of field.',
        negativePrompt: 'blurry, watermark, distortion',
        audioPrompt: null,
        dialogueText: null,
        sfxCue: 'Subtle room ambience',
        shotType: 'Medium',
        cameraMovement: 'Dolly In',
        filmLut: 'Anamorphic 35mm',
        lightingNotes: 'Balanced natural key light',
        modelId: 'wan-2.2-14b',
        routingReason: 'Wan 2.2 (14B) selected for realistic cutaway texture.',
        durationSec: 4,
        chainToNext: false,
        creditCost: calculateSceneCreditCost('wan-2.2-14b', 4),
        status: 'pending_approval',
        progress: 0,
        seed: Math.floor(100_000 + Math.random() * 899_999),
        creditState: 'none',
        initImageDataUrl: null,
        lastFrameDataUrl: null,
        criticScore: null,
        criticRetryCount: 0,
        criticNote: null,
        errorMessage: null,
      };
      set({
        scenes: [...state.scenes, newScene],
        projectStatus: 'awaiting_approval',
      });
      persistSnapshot(extractSnapshot(get()));
    },

    removeScene: (sceneId) => {
      const state = get();
      if (state.isExecutingPipeline || state.scenes.length <= 1) return;
      const nextScenes = state.scenes
        .filter((s) => s.id !== sceneId)
        .map((s, idx) => ({ ...s, sceneIndex: idx }));
      set({
        scenes: nextScenes,
        projectStatus: 'awaiting_approval',
      });
      persistSnapshot(extractSnapshot(get()));
    },

    approveAndExecute: async () => {
      const state = get();
      if (state.isExecutingPipeline || state.scenes.length === 0) return;

      const masteringSurcharge = calculateMasteringSurcharge(
        state.scenes,
        state.masteringTier
      );
      const totalRequired = calculateTotalCredits(state.scenes, state.masteringTier);
      const runToken = ++activeExecutionToken;
      const batchId = `${state.projectId}-${Date.now().toString(36)}`;

      set({ pipelineError: null });

      let nextWallet: WalletState;
      try {
        nextWallet = holdCreditsForAmount(
          state.wallet,
          totalRequired,
          `hold:${batchId}`,
          `Atomic hold (${totalRequired} cr) for ${state.projectTitle}${
            masteringSurcharge > 0 ? ' + 4K/60fps Cinema Master' : ''
          }`
        );
      } catch (err) {
        set({
          pipelineError:
            err instanceof Error ? err.message : 'Insufficient credits for render.',
        });
        return;
      }

      const queuedScenes: StoryboardScene[] = state.scenes.map((s) => ({
        ...s,
        status: 'queued',
        progress: 0,
        creditState: 'held',
        initImageDataUrl: null,
        lastFrameDataUrl: null,
        generatedVideoUrl: null,
        criticScore: null,
        criticRetryCount: 0,
        criticNote: null,
        routerWeights: null,
        routerDominantExpert: null,
        routerTimestep: null,
        errorMessage: null,
      }));

      const dispatchMsg: ChatTurn = {
        id: `sys-dispatch-${Date.now()}`,
        role: 'system',
        content: `Approved OmniEngine run. Held ${totalRequired} credits${
          masteringSurcharge > 0 ? ' (incl. 4K/60fps Real-ESRGAN + RIFE mastering)' : ''
        }.`,
        createdAt: new Date().toISOString(),
      };

      set({
        wallet: nextWallet,
        scenes: queuedScenes,
        projectStatus: 'generating',
        workspaceTab: 'pipeline',
        isExecutingPipeline: true,
        messages: [...state.messages, dispatchMsg],
      });

      const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
      const shouldFailScene2 = get().simulateFailureOnScene2;
      const shouldTriggerCriticOnScene1 = get().simulateCriticDefectOnScene1;
      const qualityGuard = get().qualityGuardEnabled;

      const executeSingleScene = async (
        idx: number,
        inheritedInitFrame: string | null
      ): Promise<{ ok: boolean; lastFrame: string | null }> => {
        const currentScene = get().scenes[idx];
        if (!currentScene || activeExecutionToken !== runToken) {
          return { ok: false, lastFrame: null };
        }

        set((cur) => ({
          scenes: cur.scenes.map((s, i) =>
            i === idx
              ? {
                  ...s,
                  status: 'running',
                  progress: 15,
                  initImageDataUrl: inheritedInitFrame,
                }
              : s
          ),
        }));

        const emitRouterSnapshot = async (timestep: number, allowRemoteFetch: boolean) => {
          const activeEngineCfg = get().engineSettings;
          const colabUrl =
            activeEngineCfg.mode === 'colab_tunnel' ? activeEngineCfg.colabTunnelUrl : '';
          let probe = computeRouterWeights(currentScene.visualPrompt, timestep);
          let source = 'local_neural_router';

          if (allowRemoteFetch) {
            try {
              const routeResp = await fetch('/api/model/route', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  prompt: currentScene.visualPrompt,
                  timestep,
                  colabTunnelUrl: colabUrl,
                }),
              });
              if (routeResp.ok) {
                const json = (await routeResp.json()) as {
                  weights: Record<OmniExpertId, number>;
                  dominantExpert: OmniExpertId;
                  weightSum: number;
                  timestep: number;
                  source?: string;
                };
                probe = {
                  architecture: 'OmniExpertRouter',
                  timestep: json.timestep,
                  weights: json.weights,
                  dominantExpert: json.dominantExpert,
                  weightSum: json.weightSum,
                };
                source = json.source ?? 'local_neural_router';
              }
            } catch {
              // keep deterministic local probe
            }
          }

          if (activeExecutionToken !== runToken) return null;
          set((cur) => ({
            activeRouterTelemetry: {
              sceneIndex: idx,
              sceneTitle: currentScene.title,
              timestep,
              weights: probe.weights,
              dominantExpert: probe.dominantExpert,
              weightSum: probe.weightSum,
              source,
            },
            scenes: cur.scenes.map((s, i) =>
              i === idx
                ? {
                    ...s,
                    routerWeights: probe.weights,
                    routerDominantExpert: probe.dominantExpert,
                    routerTimestep: timestep,
                  }
                : s
            ),
          }));
          return probe;
        };

        await emitRouterSnapshot(860, true);

        let remoteLastFrame: string | null = null;
        let remoteVideoUrl: string | null = null;
        const activeEngine = get().engineSettings;
        const isRemoteCompute =
          activeEngine.mode === 'hf_gradio_space' || activeEngine.mode === 'colab_tunnel';

        if (isRemoteCompute && !(shouldFailScene2 && idx === 1)) {
          const remoteUrl =
            activeEngine.mode === 'hf_gradio_space'
              ? activeEngine.gradioSpaceUrl
              : activeEngine.colabTunnelUrl;
          const payload = buildOmniEnginePayload({
            scene: get().scenes[idx],
            aspectRatio: get().aspectRatio,
            targetFps: get().targetFps,
            assets: get().productionAssets,
            daw: get().daw,
            masteringTier: get().masteringTier,
            qualityGuard,
          });
          set((cur) => ({
            scenes: cur.scenes.map((s, i) =>
              i === idx ? { ...s, progress: 45 } : s
            ),
          }));
          void emitRouterSnapshot(480, false);

          try {
            const remoteResp = await fetch('/api/engine/generate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                mode: activeEngine.mode,
                url: remoteUrl,
                apiName: activeEngine.gradioApiName,
                projectId: get().projectId,
                sceneId: currentScene.id,
                payload,
              }),
            });
            const remoteJson = (await remoteResp.json()) as {
              ok?: boolean;
              outputUrl?: string | null;
              lastFrameDataUrl?: string | null;
              error?: string;
            };
            if (!remoteResp.ok || !remoteJson.ok) {
              throw new Error(remoteJson.error || `Remote engine HTTP ${remoteResp.status}`);
            }
            remoteLastFrame = remoteJson.lastFrameDataUrl ?? null;
            remoteVideoUrl = remoteJson.outputUrl ?? null;
            await emitRouterSnapshot(140, false);
          } catch (err) {
            const refundedWallet = releaseHeldCredits(
              get().wallet,
              currentScene.creditCost,
              `release:${batchId}:${currentScene.id}`,
              `Auto-refund after remote GPU adapter error on scene #${idx + 1}`
            );
            set((cur) => ({
              wallet: refundedWallet,
              scenes: cur.scenes.map((s, i) =>
                i === idx
                  ? {
                      ...s,
                      status: 'failed',
                      progress: 45,
                      creditState: 'released',
                      errorMessage:
                        err instanceof Error
                          ? `${err.message} (credits refunded)`
                          : 'Remote GPU adapter error (credits refunded).',
                    }
                  : s
              ),
            }));
            return { ok: false, lastFrame: null };
          }
        } else {
          const stepTimesteps: Record<number, number> = {
            42: 620,
            72: 360,
            88: 140,
          };
          for (const pct of [42, 72, 88]) {
            await sleep(240);
            if (activeExecutionToken !== runToken) return { ok: false, lastFrame: null };
            await emitRouterSnapshot(stepTimesteps[pct] ?? 240, false);

            if (shouldFailScene2 && idx === 1 && pct >= 72) {
              const refundedWallet = releaseHeldCredits(
                get().wallet,
                currentScene.creditCost,
                `release:${batchId}:${currentScene.id}`,
                `Auto-refund for failed OmniEngine scene #${idx + 1} (${currentScene.modelId})`
              );
              set((cur) => ({
                wallet: refundedWallet,
                scenes: cur.scenes.map((s, i) =>
                  i === idx
                    ? {
                        ...s,
                        status: 'failed',
                        progress: 72,
                        creditState: 'released',
                        errorMessage:
                          'OmniEngine GPU OOM simulated — scene credits automatically refunded.',
                      }
                    : s
                ),
              }));
              return { ok: false, lastFrame: null };
            }

            set((cur) => ({
              scenes: cur.scenes.map((s, i) =>
                i === idx ? { ...s, progress: pct } : s
              ),
            }));
          }
        }

        // Autonomous AI Vision Critic (Quality Guard)
        if (qualityGuard) {
          set((cur) => ({
            scenes: cur.scenes.map((s, i) =>
              i === idx ? { ...s, status: 'critic_review', progress: 92 } : s
            ),
          }));
          await sleep(220);
          if (activeExecutionToken !== runToken) return { ok: false, lastFrame: null };

          const pass1 = evaluateVisionCriticPass({
            scene: get().scenes[idx],
            attempt: 1,
            forceDefectOnFirstAttempt: shouldTriggerCriticOnScene1 && idx === 0,
          });

          if (!pass1.passed) {
            set((cur) => ({
              scenes: cur.scenes.map((s, i) =>
                i === idx
                  ? {
                      ...s,
                      status: 'retrying',
                      progress: 40,
                      visualPrompt: pass1.correctedPrompt,
                      criticRetryCount: 1,
                      criticScore: pass1.score,
                      criticNote: pass1.note,
                    }
                  : s
              ),
            }));
            await sleep(420);
            if (activeExecutionToken !== runToken) return { ok: false, lastFrame: null };

            const pass2 = evaluateVisionCriticPass({
              scene: get().scenes[idx],
              attempt: 2,
              forceDefectOnFirstAttempt: true,
            });
            set((cur) => ({
              scenes: cur.scenes.map((s, i) =>
                i === idx
                  ? {
                      ...s,
                      criticScore: pass2.score,
                      criticNote: pass2.note,
                    }
                  : s
              ),
            }));
          } else {
            set((cur) => ({
              scenes: cur.scenes.map((s, i) =>
                i === idx
                  ? {
                      ...s,
                      criticScore: pass1.score,
                      criticNote: pass1.note,
                    }
                  : s
              ),
            }));
          }
        }

        const lastFrameDataUrl =
          remoteLastFrame || createSyntheticKeyframeDataUrl(get().scenes[idx]);
        const committedWallet = commitHeldCredits(
          get().wallet,
          currentScene.creditCost,
          `commit:${batchId}:${currentScene.id}`,
          `Committed ${currentScene.creditCost} credits for scene #${idx + 1} (${currentScene.modelId})`
        );

        set((cur) => ({
          wallet: committedWallet,
          scenes: cur.scenes.map((s, i) =>
            i === idx
              ? {
                  ...s,
                  status: 'completed',
                  progress: 100,
                  creditState: 'committed',
                  lastFrameDataUrl,
                  generatedVideoUrl: remoteVideoUrl,
                }
              : s
          ),
        }));

        return { ok: true, lastFrame: lastFrameDataUrl };
      };

      // Execute scenes respecting Seamless Continuity chains (Scene N -> Scene N+1 init_image)
      let prevLastFrame: string | null = null;
      let anyFailed = false;

      for (let i = 0; i < queuedScenes.length; i++) {
        if (activeExecutionToken !== runToken) return;
        const prevScene = i > 0 ? get().scenes[i - 1] : null;
        const initFrame = prevScene?.chainToNext ? prevLastFrame : null;
        const result = await executeSingleScene(i, initFrame);
        if (!result.ok) {
          anyFailed = true;
          prevLastFrame = null;
        } else {
          prevLastFrame = result.lastFrame;
        }
      }

      if (activeExecutionToken !== runToken) return;

      if (anyFailed) {
        // Release held credits for any remaining un-committed scenes + mastering surcharge
        const remainingHeld = get().wallet.heldCredits;
        if (remainingHeld > 0) {
          const finalRefundWallet = releaseHeldCredits(
            get().wallet,
            remainingHeld,
            `release_rem:${batchId}`,
            'Released remaining held credits after aborted render'
          );
          set({ wallet: finalRefundWallet });
        }

        const failMsg: ChatTurn = {
          id: `sys-fail-${Date.now()}`,
          role: 'system',
          content:
            'Render failed on Scene 2. All un-committed held credits were automatically refunded to your balance.',
          createdAt: new Date().toISOString(),
        };
        set({
          projectStatus: 'failed',
          isExecutingPipeline: false,
          pipelineError:
            'Scene 2 failed during OmniEngine render. Held credits were automatically refunded.',
          messages: [...get().messages, failMsg],
        });
        persistSnapshot(extractSnapshot(get()));
        return;
      }

      // Stitching + Optional 4K 60fps Cinema Mastering Pass
      if (state.masteringTier === 'cinema_4k_60fps' && masteringSurcharge > 0) {
        set({ projectStatus: 'mastering_4k' });
        await sleep(700);
        if (activeExecutionToken !== runToken) return;
        const masteredWallet = commitHeldCredits(
          get().wallet,
          masteringSurcharge,
          `commit_master:${batchId}`,
          `4K 60fps Cinema Mastering (Real-ESRGAN + RIFE)`
        );
        set({ wallet: masteredWallet });
      } else {
        set({ projectStatus: 'stitching' });
        await sleep(500);
        if (activeExecutionToken !== runToken) return;
      }

      const completeMsg: ChatTurn = {
        id: `sys-done-${Date.now()}`,
        role: 'system',
        content: `OmniEngine render & 4-track DAW assembly complete (${
          state.masteringTier === 'cinema_4k_60fps' ? '4K · 60fps Cinema Master' : '1080p · 24fps'
        }).`,
        createdAt: new Date().toISOString(),
      };

      set({
        projectStatus: 'completed',
        workspaceTab: 'timeline',
        isExecutingPipeline: false,
        messages: [...get().messages, completeMsg],
      });
      persistSnapshot(extractSnapshot(get()));
    },

    topUp: (credits, packName) => {
      const updatedWallet = topUpCredits(
        get().wallet,
        credits,
        `topup:${Date.now().toString(36)}`,
        `Added ${packName} (+${credits} credits)`
      );
      set({ wallet: updatedWallet, pipelineError: null });
      persistSnapshot(extractSnapshot(get()));
    },

    resetProject: () => {
      activeExecutionToken++;
      const fresh = buildInitialState();
      const preservedWallet =
        get().wallet.heldCredits === 0 ? get().wallet : fresh.wallet;
      const next = {
        ...fresh,
        wallet: preservedWallet,
        brandKit: get().brandKit,
        productionAssets: get().productionAssets,
        daw: get().daw,
        engineSettings: get().engineSettings,
      };
      persistSnapshot(next);
      set({
        ...next,
        route: 'studio',
        workspaceTab: 'storyboard',
        activeRouterTelemetry: null,
        isGeneratingScript: false,
        isExecutingPipeline: false,
        directorError: null,
        pipelineError: null,
      });
    },
  };
});

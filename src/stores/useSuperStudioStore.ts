import { create } from 'zustand';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase.ts';
import {
  MODELS_REGISTRY,
  getModelById,
  type AspectRatio,
  type ModelCategory,
} from '../config/models.registry.ts';
import { FALLBACK_COMMUNITY_REMIXES, SHOWCASE_MEDIA } from '../config/showcase.data.ts';
import {
  DEFAULT_CAMERA_CONFIG,
  type CameraMotionConfig,
  type CommunityRemixDTO,
  type CustomEndpointDTO,
  type CustomEndpointTargetType,
  type GenerationJobDTO,
  type LoraModelDTO,
  type PipelineRunDTO,
  type PipelineStepConfig,
  type StudioMode,
} from '../lib/studioTypes.ts';

interface StudioUserProfile {
  uid: string;
  email: string;
  displayName: string;
  unlimited: boolean;
}

export interface StudioKeyInfo {
  id: number;
  label: string;
  keyPrefix: string;
  keyHint: string;
  webhookUrl: string | null;
  hasWebhook: boolean;
  totalCalls: number;
  lastUsedAt: string | null;
  rotatedAt: string;
}

export interface HybridEventItem {
  id: string;
  eventType: string;
  endpoint: string;
  method: string;
  source: string;
  statusCode: number;
  latencyMs: number;
  payloadSummary: string;
  webhookStatus: string;
  createdAt: string;
}

export type KeyHubTabId = 'keys' | 'custom' | 'pipeline' | 'specs' | 'events' | 'guides';

interface SuperStudioState {
  mode: StudioMode;
  catalogOpen: boolean;
  galleryOpen: boolean;
  keyHubOpen: boolean;
  keyHubTab: KeyHubTabId;
  activeModelId: string;
  prompt: string;
  negativePrompt: string;
  seed: number;
  aspectRatio: AspectRatio;
  cameraConfig: CameraMotionConfig;
  selectedLoraId: string | null;
  loraWeight: number;
  modelParams: Record<string, string | number | boolean>;
  selectedStyleId: string;
  customWorkflowJson: string;
  enhancingPrompt: boolean;
  generating: boolean;
  batchCount: number;
  batchSeedMode: 'random' | 'incremental';
  batchSeedStep: number;
  compareJobIds: string[];
  comparatorOpen: boolean;
  pendingUndoJob: { job: GenerationJobDTO; index: number } | null;
  errorBanner: string | null;
  noticeBanner: string | null;

  authUser: StudioUserProfile | null;
  authReady: boolean;

  studioKey: StudioKeyInfo | null;
  revealedRawKey: string | null;
  hybridEvents: HybridEventItem[];
  customEndpoints: CustomEndpointDTO[];
  pipelineRuns: PipelineRunDTO[];
  runningPipeline: boolean;

  jobs: GenerationJobDTO[];
  activeJobId: string | null;
  activeMediaUrl: string;
  activeComparisonUrl: string | null;
  loras: LoraModelDTO[];
  remixes: CommunityRemixDTO[];
  catalogFilter: ModelCategory | 'all';
  catalogSearch: string;

  setMode: (mode: StudioMode) => void;
  setCatalogOpen: (open: boolean) => void;
  setGalleryOpen: (open: boolean) => void;
  setKeyHubOpen: (open: boolean, tab?: KeyHubTabId) => void;
  setKeyHubTab: (tab: KeyHubTabId) => void;
  setCatalogFilter: (cat: ModelCategory | 'all') => void;
  setCatalogSearch: (search: string) => void;
  selectModel: (modelId: string) => void;
  setPrompt: (prompt: string) => void;
  setNegativePrompt: (negativePrompt: string) => void;
  setSeed: (seed: number) => void;
  setBatchCount: (count: number) => void;
  setBatchSeedMode: (mode: 'random' | 'incremental') => void;
  setBatchSeedStep: (step: number) => void;
  toggleCompareJob: (jobId: string) => void;
  setCompareJobs: (jobIds: string[]) => void;
  setComparatorOpen: (open: boolean) => void;
  deleteJobWithUndo: (jobId: string) => void;
  undoDeletedJob: () => void;
  dismissUndoToast: () => void;
  setAspectRatio: (ratio: AspectRatio) => void;
  setCameraConfig: (config: Partial<CameraMotionConfig>) => void;
  setSelectedLora: (id: string | null, weight?: number) => void;
  setModelParam: (key: string, value: string | number | boolean) => void;
  setSelectedStyleId: (id: string) => void;
  setCustomWorkflowJson: (json: string) => void;
  setActiveJob: (jobId: string) => void;
  setActiveMedia: (url: string, comparisonUrl?: string | null) => void;
  clearBanners: () => void;
  clearRevealedKey: () => void;

  initStudio: () => () => void;
  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
  enhancePrompt: (styleLabel?: string) => Promise<void>;
  submitGeneration: (overrides?: {
    mode?: StudioMode;
    modelId?: string;
    prompt?: string;
    customWorkflow?: Record<string, unknown> | null;
  }) => Promise<void>;
  submitBatchGeneration: (overrides?: {
    count?: number;
    mode?: StudioMode;
    modelId?: string;
    prompt?: string;
  }) => Promise<void>;
  loadWorkflowForModel: (modelId: string) => Promise<void>;
  startLoraTraining: (payload: {
    name: string;
    triggerWord: string;
    baseModel: string;
    datasetCount: number;
    steps: number;
    learningRate: number;
    networkDim: number;
  }) => Promise<void>;
  applyRemix: (remix: CommunityRemixDTO) => Promise<void>;
  publishCurrentToGallery: (title: string) => Promise<void>;
  fetchRemixes: () => Promise<void>;
  fetchUserData: () => Promise<void>;
  rotateStudioKey: (label?: string) => Promise<void>;
  saveWebhookUrl: (webhookUrl: string | null) => Promise<void>;
  sendTestHybridEvent: () => Promise<void>;
  replayHybridEvent: (ev: HybridEventItem) => Promise<void>;
  createCustomEndpoint: (payload: {
    slug: string;
    name: string;
    description: string;
    targetType: CustomEndpointTargetType;
    modelId: string;
    promptTemplate: string;
    defaultAspectRatio: AspectRatio;
    pipelineSteps?: PipelineStepConfig[];
  }) => Promise<CustomEndpointDTO | null>;
  toggleCustomEndpoint: (id: string, enabled: boolean) => Promise<void>;
  deleteCustomEndpoint: (id: string) => Promise<void>;
  testCustomEndpoint: (
    id: string,
    input: string
  ) => Promise<{
    endpoint: string;
    status: number;
    latencyMs: number;
    renderedPrompt: string;
    response: Record<string, unknown>;
  } | null>;
  runChainedPipeline: (payload: {
    name: string;
    prompt: string;
    aspect_ratio: AspectRatio;
    steps: PipelineStepConfig[];
  }) => Promise<{
    run: PipelineRunDTO;
    outputs: Record<string, string | null | undefined>;
    finalPrompt: string;
  } | null>;
}

const DEFAULT_MODEL = MODELS_REGISTRY[0];
const pendingDeleteTimers = new Map<string, ReturnType<typeof setTimeout>>();

export const useSuperStudioStore = create<SuperStudioState>((set, get) => ({
  mode: 'cinema',
  catalogOpen: false,
  galleryOpen: false,
  keyHubOpen: false,
  keyHubTab: 'keys',
  activeModelId: DEFAULT_MODEL.id,
  prompt:
    'Klasické tmavé kovové kupé jedoucí po mlhavé pobřežní silnici za soumraku, teplé jantarové světlomety prořezávající mořskou mlhu, odrazy na mokrém asfaltu, 35mm anamorfický objektiv.',
  negativePrompt: 'rozmazané, vodoznak, blikání, zdeformovaná geometrie, plastová pleť',
  seed: 402918,
  aspectRatio: '16:9',
  cameraConfig: { ...DEFAULT_CAMERA_CONFIG },
  selectedLoraId: null,
  loraWeight: 0.8,
  modelParams: { ...DEFAULT_MODEL.defaultParams },
  selectedStyleId: 'anamorphic-35',
  customWorkflowJson: '',
  enhancingPrompt: false,
  generating: false,
  batchCount: 1,
  batchSeedMode: 'random',
  batchSeedStep: 10,
  compareJobIds: [],
  comparatorOpen: false,
  pendingUndoJob: null,
  errorBanner: null,
  noticeBanner: null,

  authUser: null,
  authReady: false,

  studioKey: null,
  revealedRawKey: null,
  hybridEvents: [],
  customEndpoints: [],
  pipelineRuns: [],
  runningPipeline: false,

  jobs: [],
  activeJobId: null,
  activeMediaUrl: SHOWCASE_MEDIA.coastal,
  activeComparisonUrl: SHOWCASE_MEDIA.alpine,
  loras: [],
  remixes: FALLBACK_COMMUNITY_REMIXES,
  catalogFilter: 'all',
  catalogSearch: '',

  setMode: (mode) => {
    set({ mode, errorBanner: null });
    const state = get();
    const current = getModelById(state.activeModelId);
    if (mode === 'cinema' && current && !['t2v', 'i2v', 'v2v'].includes(current.category)) {
      get().selectModel('own-seedance-2.5-pro');
    } else if (mode === 'canvas' && current && !['t2i', 'inpaint', 'upscale'].includes(current.category)) {
      get().selectModel('flux-1-dev');
    } else if (mode === 'audio' && current && !['tts', 'sfx', 'lipsync'].includes(current.category)) {
      get().selectModel('f5-tts');
    } else if (mode === 'graph' && !state.customWorkflowJson) {
      void get().loadWorkflowForModel(state.activeModelId);
    }
  },
  setCatalogOpen: (catalogOpen) => set({ catalogOpen }),
  setGalleryOpen: (galleryOpen) => set({ galleryOpen }),
  setKeyHubOpen: (keyHubOpen, tab) =>
    set((s) => ({ keyHubOpen, keyHubTab: tab ?? s.keyHubTab })),
  setKeyHubTab: (keyHubTab) => set({ keyHubTab }),
  setCatalogFilter: (catalogFilter) => set({ catalogFilter }),
  setCatalogSearch: (catalogSearch) => set({ catalogSearch }),

  selectModel: (modelId) => {
    const model = getModelById(modelId);
    if (!model) return;
    set((s) => ({
      activeModelId: model.id,
      modelParams: { ...model.defaultParams },
      aspectRatio: model.supportedAspectRatios.includes(s.aspectRatio)
        ? s.aspectRatio
        : model.supportedAspectRatios[0],
      catalogOpen: false,
      errorBanner: null,
    }));
    if (get().mode === 'graph') {
      void get().loadWorkflowForModel(model.id);
    }
  },

  setPrompt: (prompt) => set({ prompt }),
  setNegativePrompt: (negativePrompt) => set({ negativePrompt }),
  setSeed: (seed) => set({ seed }),
  setBatchCount: (batchCount) => set({ batchCount: Math.max(1, Math.min(8, Math.round(batchCount))) }),
  setBatchSeedMode: (batchSeedMode) => set({ batchSeedMode }),
  setBatchSeedStep: (batchSeedStep) =>
    set({ batchSeedStep: Math.max(1, Math.min(100_000, Math.round(batchSeedStep) || 1)) }),
  toggleCompareJob: (jobId) =>
    set((s) => {
      if (s.compareJobIds.includes(jobId)) {
        const next = s.compareJobIds.filter((id) => id !== jobId);
        return { compareJobIds: next, comparatorOpen: next.length === 0 ? false : s.comparatorOpen };
      }
      if (s.compareJobIds.length >= 4) {
        return { noticeBanner: 'Do bočního porovnávače lze vybrat maximálně 4 varianty najednou.' };
      }
      const next = [...s.compareJobIds, jobId];
      return { compareJobIds: next, comparatorOpen: next.length >= 2 ? true : s.comparatorOpen };
    }),
  setCompareJobs: (jobIds) =>
    set({ compareJobIds: jobIds.slice(0, 4), comparatorOpen: jobIds.length >= 2 }),
  setComparatorOpen: (comparatorOpen) => set({ comparatorOpen }),
  deleteJobWithUndo: (jobId) => {
    const s = get();
    const index = s.jobs.findIndex((j) => j.id === jobId);
    if (index === -1) return;
    const job = s.jobs[index];

    const existingTimer = pendingDeleteTimers.get(jobId);
    if (existingTimer) clearTimeout(existingTimer);

    const nextJobs = s.jobs.filter((j) => j.id !== jobId);
    const nextCompare = s.compareJobIds.filter((id) => id !== jobId);
    const nextActiveId = s.activeJobId === jobId ? (nextJobs[0]?.id ?? null) : s.activeJobId;
    const nextActive = nextJobs.find((j) => j.id === nextActiveId);

    set({
      jobs: nextJobs,
      compareJobIds: nextCompare,
      comparatorOpen: nextCompare.length < 1 ? false : s.comparatorOpen,
      activeJobId: nextActiveId,
      activeMediaUrl: nextActive?.outputUrl || s.activeMediaUrl,
      pendingUndoJob: { job, index },
    });

    const timer = setTimeout(() => {
      pendingDeleteTimers.delete(jobId);
      set((curr) =>
        curr.pendingUndoJob?.job.id === jobId ? { pendingUndoJob: null } : {}
      );
      if (!jobId.startsWith('guest-')) {
        void authFetch(`/api/jobs/${encodeURIComponent(jobId)}`, {
          method: 'DELETE',
        }).catch(() => undefined);
      }
    }, 6000);
    pendingDeleteTimers.set(jobId, timer);
  },
  undoDeletedJob: () => {
    const pending = get().pendingUndoJob;
    if (!pending) return;
    const timer = pendingDeleteTimers.get(pending.job.id);
    if (timer) {
      clearTimeout(timer);
      pendingDeleteTimers.delete(pending.job.id);
    }
    set((s) => {
      if (s.jobs.some((j) => j.id === pending.job.id)) {
        return { pendingUndoJob: null };
      }
      const next = [...s.jobs];
      const safeIdx = Math.min(pending.index, next.length);
      next.splice(safeIdx, 0, pending.job);
      return {
        jobs: next,
        pendingUndoJob: null,
        noticeBanner: `Varianta (seed ${pending.job.seed}) byla obnovena.`,
      };
    });
  },
  dismissUndoToast: () => set({ pendingUndoJob: null }),
  setAspectRatio: (aspectRatio) => set({ aspectRatio }),
  setCameraConfig: (partial) =>
    set((s) => ({ cameraConfig: { ...s.cameraConfig, ...partial } })),
  setSelectedLora: (selectedLoraId, loraWeight) =>
    set((s) => ({ selectedLoraId, loraWeight: loraWeight ?? s.loraWeight })),
  setModelParam: (key, value) =>
    set((s) => ({ modelParams: { ...s.modelParams, [key]: value } })),
  setSelectedStyleId: (selectedStyleId) => set({ selectedStyleId }),
  setCustomWorkflowJson: (customWorkflowJson) => set({ customWorkflowJson }),
  setActiveJob: (activeJobId) => {
    const found = get().jobs.find((j) => j.id === activeJobId);
    set({
      activeJobId,
      activeMediaUrl: found?.outputUrl || get().activeMediaUrl,
      activeComparisonUrl: found?.comparisonUrl ?? null,
    });
  },
  setActiveMedia: (activeMediaUrl, activeComparisonUrl = null) =>
    set({ activeMediaUrl, activeComparisonUrl }),
  clearBanners: () => set({ errorBanner: null, noticeBanner: null }),
  clearRevealedKey: () => set({ revealedRawKey: null }),

  fetchRemixes: async () => {
    try {
      const res = await fetch('/api/community/remixes');
      if (!res.ok) return;
      const data = (await res.json()) as { remixes?: CommunityRemixDTO[] };
      if (data.remixes && data.remixes.length > 0) {
        set({ remixes: data.remixes });
      }
    } catch {
      // Zachová výchozí ukázkovou galerii
    }
  },

  fetchUserData: async () => {
    if (!auth.currentUser) return;
    try {
      const [meRes, jobsRes, loraRes, eventsRes, endpointsRes, pipeRes] = await Promise.all([
        authFetch('/api/me'),
        authFetch('/api/jobs'),
        authFetch('/api/lora'),
        authFetch('/api/events/history'),
        authFetch('/api/custom-endpoints'),
        authFetch('/api/pipelines/history'),
      ]);
      if (meRes.ok) {
        const meJson = (await meRes.json()) as {
          user: StudioUserProfile;
          studioKey: StudioKeyInfo | null;
        };
        set({ authUser: meJson.user, studioKey: meJson.studioKey });
      }
      if (jobsRes.ok) {
        const jobsJson = (await jobsRes.json()) as { jobs: GenerationJobDTO[] };
        set({ jobs: jobsJson.jobs });
        const latestCompleted = jobsJson.jobs.find((j) => j.outputUrl);
        if (latestCompleted?.outputUrl) {
          set({
            activeJobId: latestCompleted.id,
            activeMediaUrl: latestCompleted.outputUrl,
            activeComparisonUrl: latestCompleted.comparisonUrl,
          });
        }
      }
      if (loraRes.ok) {
        const loraJson = (await loraRes.json()) as { loras: LoraModelDTO[] };
        set({ loras: loraJson.loras });
      }
      if (eventsRes.ok) {
        const evJson = (await eventsRes.json()) as { events: HybridEventItem[] };
        set({ hybridEvents: evJson.events });
      }
      if (endpointsRes.ok) {
        const epJson = (await endpointsRes.json()) as { endpoints: CustomEndpointDTO[] };
        set({ customEndpoints: epJson.endpoints });
      }
      if (pipeRes.ok) {
        const prJson = (await pipeRes.json()) as { runs: PipelineRunDTO[] };
        set({ pipelineRuns: prJson.runs });
      }
    } catch (err) {
      console.error('Chyba při načítání dat studia:', err);
    }
  },

  initStudio: () => {
    void get().fetchRemixes();
    void get().loadWorkflowForModel(get().activeModelId);
    void fetch('/api/events/history')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { events?: HybridEventItem[] } | null) => {
        if (d?.events) set({ hybridEvents: d.events });
      })
      .catch(() => undefined);

    const jobSse = new EventSource('/api/jobs/stream');
    jobSse.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as {
          jobId: string;
          status: GenerationJobDTO['status'];
          progress: number;
          activeNode: string;
          outputUrl?: string | null;
          comparisonUrl?: string | null;
          previewNote?: string | null;
          providerUsed?: GenerationJobDTO['providerUsed'];
          errorMessage?: string | null;
        };
        set((s) => {
          const nextJobs = s.jobs.map((j) =>
            j.id === msg.jobId
              ? {
                  ...j,
                  status: msg.status,
                  progress: msg.progress,
                  activeNode: msg.activeNode,
                  outputUrl: msg.outputUrl ?? j.outputUrl,
                  comparisonUrl: msg.comparisonUrl ?? j.comparisonUrl,
                  previewNote: msg.previewNote ?? j.previewNote,
                  providerUsed: msg.providerUsed ?? j.providerUsed,
                  errorMessage: msg.errorMessage ?? j.errorMessage,
                }
              : j
          );
          const isActive = s.activeJobId === msg.jobId;
          const isDone = msg.status === 'completed' || msg.status === 'failed';
          const anyPendingInBatch = (() => {
            const activeJob = nextJobs.find((j) => j.id === s.activeJobId);
            const activeBatchId = activeJob?.params?.['batchId'];
            if (typeof activeBatchId === 'string' && activeBatchId.length > 0) {
              return nextJobs.some(
                (j) =>
                  j.params?.['batchId'] === activeBatchId &&
                  (j.status === 'queued' || j.status === 'processing')
              );
            }
            return false;
          })();
          const hasAnyRunning = anyPendingInBatch || nextJobs.some(
            (j) => j.id === s.activeJobId && (j.status === 'queued' || j.status === 'processing')
          );
          return {
            jobs: nextJobs,
            generating: isDone ? hasAnyRunning : s.generating,
            activeMediaUrl: isActive && msg.outputUrl ? msg.outputUrl : s.activeMediaUrl,
            activeComparisonUrl:
              isActive && msg.comparisonUrl !== undefined
                ? msg.comparisonUrl
                : s.activeComparisonUrl,
            errorBanner:
              isActive && msg.status === 'failed'
                ? msg.errorMessage || 'Generování selhalo.'
                : s.errorBanner,
            noticeBanner:
              isActive && msg.status === 'completed' && msg.previewNote
                ? msg.previewNote
                : s.noticeBanner,
          };
        });
      } catch {
        // Ignorovat neúplné SSE zprávy
      }
    };

    const eventSse = new EventSource('/api/events/stream');
    eventSse.onmessage = (event) => {
      try {
        const ev = JSON.parse(event.data) as HybridEventItem;
        set((s) => ({
          hybridEvents: [ev, ...s.hybridEvents.filter((x) => x.id !== ev.id)].slice(0, 40),
        }));
      } catch {
        // Ignorovat
      }
    };

    const unsubAuth = onAuthStateChanged(auth, (fbUser: User | null) => {
      if (fbUser) {
        set({
          authReady: true,
          authUser: {
            uid: fbUser.uid,
            email: fbUser.email || '',
            displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Tvůrce',
            unlimited: true,
          },
        });
        void get().fetchUserData();
      } else {
        set({ authReady: true, authUser: null, studioKey: null, revealedRawKey: null });
      }
    });

    return () => {
      jobSse.close();
      eventSse.close();
      unsubAuth();
    };
  },

  signIn: async () => {
    try {
      set({ errorBanner: null });
      await signInWithGoogle();
    } catch (err) {
      set({
        errorBanner:
          err instanceof Error ? err.message : 'Přihlášení bylo zrušeno nebo zablokováno.',
      });
    }
  },

  signOutUser: async () => {
    await logOut();
    set({
      authUser: null,
      studioKey: null,
      revealedRawKey: null,
      customEndpoints: [],
      pipelineRuns: [],
      jobs: [],
      loras: [],
      noticeBanner: 'Odhlášeno.',
    });
  },

  enhancePrompt: async (styleLabel) => {
    const s = get();
    if (!s.prompt.trim()) return;
    set({ enhancingPrompt: true, errorBanner: null });
    try {
      const res = await authFetch('/api/prompt/enhance', {
        method: 'POST',
        body: JSON.stringify({
          prompt: s.prompt,
          modelId: s.activeModelId,
          cameraConfig: s.cameraConfig,
          styleLabel,
        }),
      });
      if (!res.ok) throw new Error('Nepodařilo se vylepšit prompt.');
      const data = (await res.json()) as {
        enhancedPrompt: string;
        negativePrompt: string;
        source: string;
      };
      set({
        prompt: data.enhancedPrompt,
        negativePrompt: data.negativePrompt,
        noticeBanner:
          data.source === 'lmstudio'
            ? 'Prompt vylepšen přes lokální LM Studio.'
            : 'Prompt vylepšen o kamerové a světelné instrukce.',
      });
    } catch (err) {
      set({
        errorBanner: err instanceof Error ? err.message : 'Vylepšení promptu selhalo.',
      });
    } finally {
      set({ enhancingPrompt: false });
    }
  },

  loadWorkflowForModel: async (modelId) => {
    try {
      const res = await fetch(`/api/workflows/${encodeURIComponent(modelId)}`);
      if (!res.ok) return;
      const data = (await res.json()) as { workflow: Record<string, unknown> };
      set({ customWorkflowJson: JSON.stringify(data.workflow, null, 2) });
    } catch {
      // Zachová předchozí JSON
    }
  },

  submitGeneration: async (overrides) => {
    const s = get();
    const targetModelId = overrides?.modelId ?? s.activeModelId;
    const model = getModelById(targetModelId);
    const promptText = (overrides?.prompt ?? s.prompt).trim();
    if (!promptText || !model) {
      set({ errorBanner: 'Zadejte prosím zadání (prompt) před spuštěním.' });
      return;
    }

    set({ generating: true, errorBanner: null, noticeBanner: null });
    try {
      const body = {
        modelId: targetModelId,
        mode: overrides?.mode ?? s.mode,
        prompt: promptText,
        negativePrompt: s.negativePrompt,
        seed: s.seed,
        aspectRatio: s.aspectRatio,
        cameraConfig: model.supportsCameraControl ? s.cameraConfig : null,
        loraId: model.supportsLoRA ? s.selectedLoraId : null,
        loraWeight: s.loraWeight,
        params: s.modelParams,
        customWorkflow: overrides?.customWorkflow ?? null,
      };
      const res = await authFetch('/api/jobs/generate', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as {
        job?: GenerationJobDTO;
        error?: string;
      };
      if (!res.ok || !json.job) {
        throw new Error(json.error || 'Nepodařilo se zařadit generování.');
      }

      set((prev) => ({
        jobs: [json.job!, ...prev.jobs],
        activeJobId: json.job!.id,
      }));
    } catch (err) {
      set({
        generating: false,
        errorBanner: err instanceof Error ? err.message : 'Požadavek na generování selhal.',
      });
    }
  },

  submitBatchGeneration: async (overrides) => {
    const s = get();
    const count = Math.max(1, Math.min(8, overrides?.count ?? s.batchCount));
    const targetModelId = overrides?.modelId ?? s.activeModelId;
    const model = getModelById(targetModelId);
    const promptText = (overrides?.prompt ?? s.prompt).trim();
    if (!promptText || !model) {
      set({ errorBanner: 'Zadejte prosím zadání (prompt) před spuštěním dávky.' });
      return;
    }

    set({ generating: true, errorBanner: null, noticeBanner: null });
    try {
      const body = {
        modelId: targetModelId,
        mode: overrides?.mode ?? s.mode,
        prompt: promptText,
        negativePrompt: s.negativePrompt,
        seed: s.seed,
        aspectRatio: s.aspectRatio,
        cameraConfig: model.supportsCameraControl ? s.cameraConfig : null,
        loraId: model.supportsLoRA ? s.selectedLoraId : null,
        loraWeight: s.loraWeight,
        params: s.modelParams,
        count,
        seedMode: s.batchSeedMode,
        seedStep: s.batchSeedStep,
        randomizeSeeds: s.batchSeedMode === 'random',
      };
      const res = await authFetch('/api/jobs/batch', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as {
        batchId?: string;
        jobs?: GenerationJobDTO[];
        seeds?: number[];
        error?: string;
      };
      if (!res.ok || !json.jobs || json.jobs.length === 0) {
        throw new Error(json.error || 'Nepodařilo se zařadit dávku variant.');
      }

      const modeLabel =
        s.batchSeedMode === 'incremental'
          ? `inkrementálně +${s.batchSeedStep}`
          : 'náhodné seedy';
      set((prev) => ({
        jobs: [...json.jobs!, ...prev.jobs],
        activeJobId: json.jobs![0].id,
        compareJobIds: json.jobs!.slice(0, 4).map((j) => j.id),
        noticeBanner: `Spuštěna dávka: ${json.jobs!.length} variant (${modeLabel}).`,
      }));
    } catch (err) {
      set({
        generating: false,
        errorBanner: err instanceof Error ? err.message : 'Dávkové generování selhalo.',
      });
    }
  },

  startLoraTraining: async (payload) => {
    set({ errorBanner: null, noticeBanner: null });
    if (!auth.currentUser) {
      set({
        loras: [
          {
            id: `local-${Date.now()}`,
            name: payload.name,
            triggerWord: payload.triggerWord,
            baseModel: payload.baseModel,
            status: 'completed',
            progress: 100,
            datasetCount: payload.datasetCount,
            steps: payload.steps,
            learningRate: payload.learningRate,
            networkDim: payload.networkDim,
            artifactUrl: `/models/loras/${payload.triggerWord.toLowerCase()}.safetensors`,
            createdAt: new Date().toISOString(),
          },
          ...get().loras,
        ],
        noticeBanner: 'Trénink LoRA připraven v náhledu. Pro uložení na účet se přihlaste.',
      });
      return;
    }

    try {
      const res = await authFetch('/api/lora/train', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { lora?: LoraModelDTO; error?: string };
      if (!res.ok || !json.lora) {
        throw new Error(json.error || 'Spuštění tréninku LoRA selhalo.');
      }
      set((s) => ({
        loras: [json.lora!, ...s.loras],
        noticeBanner: `Trénink adaptéru ${json.lora!.name} byl spuštěn.`,
      }));
      setTimeout(() => {
        void get().fetchUserData();
      }, 4500);
    } catch (err) {
      set({
        errorBanner: err instanceof Error ? err.message : 'Trénink LoRA selhal.',
      });
    }
  },

  applyRemix: async (remix) => {
    const targetMode: StudioMode =
      remix.category === 'tts' || remix.category === 'sfx' || remix.category === 'lipsync'
        ? 'audio'
        : remix.category === 't2i' || remix.category === 'inpaint' || remix.category === 'upscale'
        ? 'canvas'
        : 'cinema';

    const model = getModelById(remix.modelId);
    set({
      mode: targetMode,
      activeModelId: model ? model.id : 'own-seedance-2.5-pro',
      prompt: remix.prompt,
      negativePrompt: remix.negativePrompt,
      seed: remix.seed,
      aspectRatio: remix.aspectRatio,
      cameraConfig: remix.cameraConfig ? { ...remix.cameraConfig } : { ...DEFAULT_CAMERA_CONFIG },
      activeMediaUrl: remix.mediaUrl,
      activeComparisonUrl: remix.comparisonUrl ?? null,
      galleryOpen: false,
      noticeBanner: `Načteno nastavení „${remix.title}“ (seed ${remix.seed}).`,
    });

    try {
      const res = await fetch(`/api/community/remixes/${encodeURIComponent(remix.id)}/remix`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = (await res.json()) as { remixCount?: number | null };
        if (typeof data.remixCount === 'number') {
          set((s) => ({
            remixes: s.remixes.map((r) =>
              r.id === remix.id ? { ...r, remixCount: data.remixCount! } : r
            ),
          }));
        }
      }
    } catch {
      // Ignorovat chybu počítadla
    }
  },

  publishCurrentToGallery: async (title) => {
    const s = get();
    if (!auth.currentUser) {
      set({ errorBanner: 'Pro publikování do galerie se nejprve přihlaste.' });
      return;
    }
    const model = getModelById(s.activeModelId);
    try {
      const res = await authFetch('/api/community/remixes', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim() || 'Bez názvu',
          modelId: s.activeModelId,
          category: model?.category ?? 't2v',
          prompt: s.prompt,
          negativePrompt: s.negativePrompt,
          seed: s.seed,
          aspectRatio: s.aspectRatio,
          cameraConfig: model?.supportsCameraControl ? s.cameraConfig : null,
          mediaUrl: s.activeMediaUrl,
          comparisonUrl: s.activeComparisonUrl,
        }),
      });
      const json = (await res.json()) as { remix?: CommunityRemixDTO; error?: string };
      if (!res.ok || !json.remix) {
        throw new Error(json.error || 'Publikování selhalo.');
      }
      set((prev) => ({
        remixes: [json.remix!, ...prev.remixes],
        noticeBanner: 'Zveřejněno v galerii Explore & Remix.',
      }));
    } catch (err) {
      set({ errorBanner: err instanceof Error ? err.message : 'Publikování selhalo.' });
    }
  },

  rotateStudioKey: async (label) => {
    if (!auth.currentUser) {
      set({ errorBanner: 'Pro vygenerování osobního klíče se přihlaste.' });
      return;
    }
    try {
      const res = await authFetch('/api/key/rotate', {
        method: 'POST',
        body: JSON.stringify({ label: label || 'Hlavní osobní klíč' }),
      });
      const json = (await res.json()) as {
        key?: StudioKeyInfo;
        rawKey?: string;
        error?: string;
      };
      if (!res.ok || !json.key || !json.rawKey) {
        throw new Error(json.error || 'Generování klíče selhalo.');
      }
      set({
        studioKey: json.key,
        revealedRawKey: json.rawKey,
        noticeBanner: 'Nový osobní klíč vygenerován. Uložte si jej — zobrazuje se pouze jednou.',
      });
    } catch (err) {
      set({ errorBanner: err instanceof Error ? err.message : 'Generování klíče selhalo.' });
    }
  },

  saveWebhookUrl: async (webhookUrl) => {
    if (!auth.currentUser) {
      set({ errorBanner: 'Pro nastavení webhooku se přihlaste.' });
      return;
    }
    try {
      const res = await authFetch('/api/key/webhook', {
        method: 'PATCH',
        body: JSON.stringify({ webhookUrl }),
      });
      const json = (await res.json()) as { key?: StudioKeyInfo; error?: string };
      if (!res.ok || !json.key) {
        throw new Error(json.error || 'Uložení webhooku selhalo.');
      }
      set({ studioKey: json.key, noticeBanner: 'Webhook byl uložen.' });
    } catch (err) {
      set({ errorBanner: err instanceof Error ? err.message : 'Uložení webhooku selhalo.' });
    }
  },

  sendTestHybridEvent: async () => {
    if (!auth.currentUser) {
      set({ errorBanner: 'Pro testovací webhook event se přihlaste.' });
      return;
    }
    try {
      const res = await authFetch('/api/key/test-event', { method: 'POST' });
      if (!res.ok) throw new Error('Testovací event se nepodařilo odeslat.');
      set({ noticeBanner: 'Testovací hybridní event byl odeslán.' });
    } catch (err) {
      set({ errorBanner: err instanceof Error ? err.message : 'Test eventu selhal.' });
    }
  },

  replayHybridEvent: async (ev) => {
    if (!auth.currentUser) {
      set({ errorBanner: 'Pro opakované odeslání eventu se přihlaste.' });
      return;
    }
    try {
      const res = await authFetch('/api/events/replay', {
        method: 'POST',
        body: JSON.stringify({
          eventType: ev.eventType,
          endpoint: ev.endpoint,
          method: ev.method === 'GET' || ev.method === 'PATCH' || ev.method === 'DELETE' ? ev.method : 'POST',
          payloadSummary: ev.payloadSummary,
        }),
      });
      if (!res.ok) throw new Error('Event se nepodařilo přehrát.');
      set({ noticeBanner: `Event ${ev.eventType} byl znovu odeslán.` });
    } catch (err) {
      set({ errorBanner: err instanceof Error ? err.message : 'Replay eventu selhal.' });
    }
  },

  createCustomEndpoint: async (payload) => {
    if (!auth.currentUser) {
      set({ errorBanner: 'Pro vytvoření vlastního endpointu se nejprve přihlaste účtem Google.' });
      return null;
    }
    set({ errorBanner: null });
    try {
      const res = await authFetch('/api/custom-endpoints', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { endpoint?: CustomEndpointDTO; error?: string };
      if (!res.ok || !json.endpoint) {
        throw new Error(json.error || 'Vytvoření endpointu selhalo.');
      }
      set((s) => ({
        customEndpoints: [json.endpoint!, ...s.customEndpoints],
        noticeBanner: `Endpoint /v1/custom/${json.endpoint!.slug} byl vytvořen.`,
      }));
      return json.endpoint;
    } catch (err) {
      set({ errorBanner: err instanceof Error ? err.message : 'Vytvoření endpointu selhalo.' });
      return null;
    }
  },

  toggleCustomEndpoint: async (id, enabled) => {
    if (!auth.currentUser) return;
    try {
      const res = await authFetch(`/api/custom-endpoints/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled }),
      });
      const json = (await res.json()) as { endpoint?: CustomEndpointDTO; error?: string };
      if (!res.ok || !json.endpoint) {
        throw new Error(json.error || 'Změna stavu endpointu selhala.');
      }
      set((s) => ({
        customEndpoints: s.customEndpoints.map((e) => (e.id === id ? json.endpoint! : e)),
      }));
    } catch (err) {
      set({ errorBanner: err instanceof Error ? err.message : 'Změna stavu selhala.' });
    }
  },

  deleteCustomEndpoint: async (id) => {
    if (!auth.currentUser) return;
    try {
      const res = await authFetch(`/api/custom-endpoints/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Smazání endpointu selhalo.');
      set((s) => ({
        customEndpoints: s.customEndpoints.filter((e) => e.id !== id),
        noticeBanner: 'Vlastní endpoint byl odstraněn.',
      }));
    } catch (err) {
      set({ errorBanner: err instanceof Error ? err.message : 'Smazání selhalo.' });
    }
  },

  testCustomEndpoint: async (id, input) => {
    if (!auth.currentUser) {
      set({ errorBanner: 'Pro testovací volání se nejprve přihlaste.' });
      return null;
    }
    set({ errorBanner: null });
    try {
      const res = await authFetch(`/api/custom-endpoints/${encodeURIComponent(id)}/test`, {
        method: 'POST',
        body: JSON.stringify({ input }),
      });
      const json = (await res.json()) as {
        endpoint?: string;
        status?: number;
        latencyMs?: number;
        renderedPrompt?: string;
        response?: Record<string, unknown>;
        error?: string;
      };
      if (!res.ok || !json.endpoint || !json.response) {
        throw new Error(json.error || 'Testovací volání selhalo.');
      }
      set((s) => ({
        customEndpoints: s.customEndpoints.map((e) =>
          e.id === id ? { ...e, callCount: e.callCount + 1, lastCalledAt: new Date().toISOString() } : e
        ),
        noticeBanner: `Test ${json.endpoint} dokončen (${json.latencyMs ?? 0} ms).`,
      }));
      return {
        endpoint: json.endpoint,
        status: json.status ?? 200,
        latencyMs: json.latencyMs ?? 0,
        renderedPrompt: json.renderedPrompt ?? input,
        response: json.response,
      };
    } catch (err) {
      set({ errorBanner: err instanceof Error ? err.message : 'Test selhal.' });
      return null;
    }
  },

  runChainedPipeline: async (payload) => {
    set({ runningPipeline: true, errorBanner: null, noticeBanner: null });
    try {
      const res = await authFetch('/api/pipelines/run', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        run?: PipelineRunDTO;
        outputs?: Record<string, string | null | undefined>;
        finalPrompt?: string;
        error?: string | null;
      };
      if (!res.ok || !json.run) {
        throw new Error(json.error || 'Spuštění řetězené pipeline selhalo.');
      }
      set((s) => ({
        runningPipeline: false,
        pipelineRuns: [json.run!, ...s.pipelineRuns].slice(0, 20),
        noticeBanner: `Pipeline „${json.run!.name}“ dokončena (${json.run!.steps.length} kroků · ${json.run!.totalLatencyMs} ms).`,
      }));
      return {
        run: json.run,
        outputs: json.outputs ?? {},
        finalPrompt: json.finalPrompt ?? payload.prompt,
      };
    } catch (err) {
      set({
        runningPipeline: false,
        errorBanner: err instanceof Error ? err.message : 'Pipeline selhala.',
      });
      return null;
    }
  },
}));

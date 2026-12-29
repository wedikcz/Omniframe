import fs from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';
import { getModelById } from '../src/config/models.registry.ts';
import type { CameraMotionConfig } from '../src/lib/studioTypes.ts';

export type ComfyWorkflowGraph = Record<
  string,
  {
    class_type: string;
    inputs: Record<string, unknown>;
    _meta?: { title?: string };
  }
>;

export interface ComfyRunInput {
  jobId: string;
  modelId: string;
  prompt: string;
  negativePrompt: string;
  seed: number;
  aspectRatio: string;
  cameraConfig?: CameraMotionConfig | null;
  loraId?: string | null;
  loraWeight?: number;
  params: Record<string, string | number | boolean>;
  customWorkflow?: ComfyWorkflowGraph | null;
  onProgress: (update: { progress: number; activeNode: string; previewNote?: string }) => void;
}

export interface ComfyRunResult {
  outputUrl: string;
  comparisonUrl: string | null;
  providerUsed: 'comfyui' | 'simulator';
  previewNote: string;
}

function getComfyUrls() {
  const baseUrl = (process.env['COMFYUI_URL'] || 'http://127.0.0.1:8188').replace(/\/+$/, '');
  const wsUrl = baseUrl.replace(/^http/i, 'ws') + '/ws';
  return { baseUrl, wsUrl };
}

export function resolveDimensions(aspectRatio: string, isVideo: boolean): { width: number; height: number } {
  const map: Record<string, [number, number]> = isVideo
    ? {
        '16:9': [1280, 720],
        '9:16': [720, 1280],
        '1:1': [768, 768],
        '4:3': [960, 720],
        '3:4': [720, 960],
        '21:9': [1344, 576],
      }
    : {
        '16:9': [1344, 768],
        '9:16': [768, 1344],
        '1:1': [1024, 1024],
        '4:3': [1152, 896],
        '3:4': [896, 1152],
        '21:9': [1536, 640],
      };
  const [width, height] = map[aspectRatio] ?? (isVideo ? [1280, 720] : [1024, 1024]);
  return { width, height };
}

export function loadWorkflowTemplate(modelId: string): ComfyWorkflowGraph {
  const model = getModelById(modelId);
  const relPath = model?.comfyWorkflowTemplatePath || 'workflows/flux_t2i.json';
  const resolved = path.resolve(process.cwd(), relPath);
  if (resolved.startsWith(process.cwd() + path.sep) && fs.existsSync(resolved)) {
    const raw = fs.readFileSync(resolved, 'utf-8');
    return JSON.parse(raw) as ComfyWorkflowGraph;
  }
  return {
    '1': {
      class_type: 'CheckpointLoaderSimple',
      inputs: { ckpt_name: 'flux1-dev-fp8.safetensors' },
      _meta: { title: 'Load Checkpoint' },
    },
    '2': {
      class_type: 'CLIPTextEncode',
      inputs: { text: '', clip: ['1', 1] },
      _meta: { title: 'Positive Prompt' },
    },
    '3': {
      class_type: 'CLIPTextEncode',
      inputs: { text: '', clip: ['1', 1] },
      _meta: { title: 'Negative Prompt' },
    },
    '4': {
      class_type: 'KSampler',
      inputs: {
        seed: 42,
        steps: 24,
        cfg: 5.5,
        sampler_name: 'euler',
        scheduler: 'simple',
        denoise: 1,
        model: ['1', 0],
        positive: ['2', 0],
        negative: ['3', 0],
      },
      _meta: { title: 'KSampler' },
    },
    '5': {
      class_type: 'SaveImage',
      inputs: { filename_prefix: 'omniframe', images: ['4', 0] },
      _meta: { title: 'Save Output' },
    },
  };
}

export function injectWorkflowParameters(
  template: ComfyWorkflowGraph,
  input: Omit<ComfyRunInput, 'onProgress'>
): ComfyWorkflowGraph {
  const graph: ComfyWorkflowGraph = JSON.parse(JSON.stringify(template));
  const model = getModelById(input.modelId);
  const isVideo = model?.category === 't2v' || model?.category === 'i2v' || model?.category === 'v2v';
  const { width, height } = resolveDimensions(input.aspectRatio, isVideo);

  for (const node of Object.values(graph)) {
    const title = (node._meta?.title || '').toLowerCase();
    if (node.class_type === 'CLIPTextEncode') {
      if (title.includes('negative')) {
        node.inputs['text'] = input.negativePrompt;
      } else {
        node.inputs['text'] = input.prompt;
      }
    }
    if (node.class_type === 'KSampler' || node.class_type === 'KSamplerAdvanced') {
      node.inputs['seed'] = input.seed;
      if (typeof input.params['steps'] === 'number') {
        node.inputs['steps'] = input.params['steps'];
      }
      if (typeof input.params['cfg'] === 'number') {
        node.inputs['cfg'] = input.params['cfg'];
      }
      if (typeof input.params['denoise'] === 'number') {
        node.inputs['denoise'] = input.params['denoise'];
      }
    }
    if (node.class_type === 'EmptyLatentImage' || node.class_type === 'EmptyHunyuanLatentVideo') {
      node.inputs['width'] = width;
      node.inputs['height'] = height;
      if (isVideo && typeof input.params['durationSec'] === 'number') {
        node.inputs['length'] = Math.max(17, Math.round(Number(input.params['durationSec']) * 16));
      }
    }
    if (node.class_type === 'LoraLoader' && input.loraId) {
      node.inputs['lora_name'] = `${input.loraId}.safetensors`;
      node.inputs['strength_model'] = input.loraWeight ?? 0.8;
      node.inputs['strength_clip'] = input.loraWeight ?? 0.8;
    }
    if (node.class_type === 'CameraCtrlMotion' && input.cameraConfig) {
      node.inputs['preset'] = input.cameraConfig.preset;
      node.inputs['pan'] = input.cameraConfig.pan;
      node.inputs['tilt'] = input.cameraConfig.tilt;
      node.inputs['zoom'] = input.cameraConfig.zoom;
      node.inputs['roll'] = input.cameraConfig.roll;
      node.inputs['speed'] = input.cameraConfig.speed;
      node.inputs['intensity'] = input.cameraConfig.intensity / 100;
    }
    if (node.class_type === 'F5TTSSynthesize') {
      node.inputs['text'] = input.prompt;
      node.inputs['speed'] = Number(input.params['speed'] ?? 1.0);
      node.inputs['emotion'] = String(input.params['emotion'] ?? 'neutral');
    }
  }
  return graph;
}

export async function checkComfyHealth(): Promise<{
  reachable: boolean;
  mode: 'live' | 'simulator';
  url: string;
  latencyMs: number;
}> {
  const { baseUrl } = getComfyUrls();
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1400);
  try {
    const res = await fetch(`${baseUrl}/system_stats`, { signal: controller.signal });
    return {
      reachable: res.ok,
      mode: res.ok ? 'live' : 'simulator',
      url: baseUrl,
      latencyMs: Date.now() - started,
    };
  } catch {
    return {
      reachable: false,
      mode: 'simulator',
      url: baseUrl,
      latencyMs: Date.now() - started,
    };
  } finally {
    clearTimeout(timer);
  }
}

const SIMULATED_VIDEO_VARIANTS = [
  '/src/assets/images/cinema_coastal_drift_1798523828389.jpg',
  '/src/assets/images/neon_alley_rain_1798523828052.jpg',
  '/src/assets/images/alpine_aerial_fpv_1798523829824.jpg',
  '/src/assets/images/architectural_atrium_1798523828850.jpg',
  '/src/assets/images/studio_product_watch_1798523828743.jpg',
  '/src/assets/images/editorial_portrait_studio_1798523829452.jpg',
];

function pickSimulatedAsset(
  modelId: string,
  prompt: string,
  seed: number,
  batchIndex?: number
): {
  outputUrl: string;
  comparisonUrl: string | null;
  note: string;
} {
  const model = getModelById(modelId);
  const p = prompt.toLowerCase();
  if (typeof batchIndex === 'number' && batchIndex >= 1) {
    const idx = (Math.abs(seed) + (batchIndex - 1)) % SIMULATED_VIDEO_VARIANTS.length;
    const compareIdx = (idx + 2) % SIMULATED_VIDEO_VARIANTS.length;
    return {
      outputUrl: SIMULATED_VIDEO_VARIANTS[idx],
      comparisonUrl: SIMULATED_VIDEO_VARIANTS[compareIdx],
      note: `Varianta #${batchIndex} (seed ${seed}) vygenerována v živé simulaci (pro GPU připojte COMFYUI_URL).`,
    };
  }
  if (model?.category === 'upscale') {
    return {
      outputUrl: '/src/assets/images/architectural_atrium_1798523828850.jpg',
      comparisonUrl: '/src/assets/images/architectural_atrium_1798523828850.jpg',
      note: '4K texture recovery completed in local simulation mode (connect COMFYUI_URL for live GPU tensors).',
    };
  }
  if (model?.category === 'lipsync' || model?.category === 'tts' || p.includes('voice') || p.includes('singer')) {
    return {
      outputUrl: '/src/assets/images/editorial_portrait_studio_1798523829452.jpg',
      comparisonUrl: null,
      note: 'Simulated waveform & phoneme timing envelope generated (live F5-TTS/LatentSync requires ComfyUI worker).',
    };
  }
  if (model?.category === 't2i' || model?.category === 'inpaint' || p.includes('watch') || p.includes('product')) {
    return {
      outputUrl: '/src/assets/images/studio_product_watch_1798523828743.jpg',
      comparisonUrl: '/src/assets/images/studio_product_watch_1798523828743.jpg',
      note: 'Canvas composition rendered in preview simulation (connect COMFYUI_URL for live FLUX/SDXL sampling).',
    };
  }
  if (p.includes('mountain') || p.includes('alpine') || p.includes('drone') || p.includes('fpv')) {
    return {
      outputUrl: '/src/assets/images/alpine_aerial_fpv_1798523829824.jpg',
      comparisonUrl: '/src/assets/images/cinema_coastal_drift_1798523828389.jpg',
      note: 'CameraCtrl aerial sequence previewed in simulation mode.',
    };
  }
  if (p.includes('kyoto') || p.includes('rain') || p.includes('alley') || p.includes('lantern')) {
    return {
      outputUrl: '/src/assets/images/neon_alley_rain_1798523828052.jpg',
      comparisonUrl: '/src/assets/images/cinema_coastal_drift_1798523828389.jpg',
      note: 'Wan 2.2 atmospheric rain preview generated in simulation mode.',
    };
  }
  return {
    outputUrl: '/src/assets/images/cinema_coastal_drift_1798523828389.jpg',
    comparisonUrl: '/src/assets/images/alpine_aerial_fpv_1798523829824.jpg',
    note: 'Cinema sequence rendered via live simulation fallback (configure COMFYUI_URL for GPU execution).',
  };
}

async function runLiveComfyWorkflow(
  graph: ComfyWorkflowGraph,
  input: ComfyRunInput
): Promise<ComfyRunResult> {
  const { baseUrl, wsUrl } = getComfyUrls();
  const clientId = `omniframe-${input.jobId}`;

  const submitRes = await fetch(`${baseUrl}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: graph, client_id: clientId }),
  });

  if (!submitRes.ok) {
    throw new Error(`ComfyUI rejected workflow (HTTP ${submitRes.status})`);
  }

  const submitJson = (await submitRes.json()) as { prompt_id?: string };
  const promptId = submitJson.prompt_id;
  if (!promptId) {
    throw new Error('ComfyUI response did not include prompt_id');
  }

  await new Promise<void>((resolve, reject) => {
    const ws = new WebSocket(`${wsUrl}?clientId=${encodeURIComponent(clientId)}`);
    const timeout = setTimeout(() => {
      ws.close();
      reject(new Error('ComfyUI execution timed out'));
    }, 180_000);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          data?: {
            prompt_id?: string;
            node?: string | null;
            value?: number;
            max?: number;
            exception_message?: string;
          };
        };
        if (msg.data?.prompt_id && msg.data.prompt_id !== promptId) return;

        if (msg.type === 'executing') {
          if (msg.data?.node === null) {
            clearTimeout(timeout);
            ws.close();
            resolve();
          } else if (msg.data?.node) {
            const nodeTitle = graph[msg.data.node]?._meta?.title || graph[msg.data.node]?.class_type || msg.data.node;
            input.onProgress({ progress: 45, activeNode: nodeTitle });
          }
        } else if (msg.type === 'progress' && msg.data?.max) {
          const pct = Math.min(96, Math.max(8, Math.round(((msg.data.value ?? 0) / msg.data.max) * 100)));
          input.onProgress({ progress: pct, activeNode: `Sampling ${msg.data.value ?? 0}/${msg.data.max}` });
        } else if (msg.type === 'execution_error') {
          clearTimeout(timeout);
          ws.close();
          reject(new Error(msg.data?.exception_message || 'ComfyUI execution error'));
        }
      } catch {
        // Ignore binary preview frames here
      }
    });

    ws.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });

  const historyRes = await fetch(`${baseUrl}/history/${encodeURIComponent(promptId)}`);
  if (!historyRes.ok) {
    throw new Error(`Failed reading ComfyUI history (HTTP ${historyRes.status})`);
  }
  const history = (await historyRes.json()) as Record<
    string,
    { outputs?: Record<string, { images?: Array<{ filename: string; subfolder?: string; type?: string }> }> }
  >;
  const outputs = history[promptId]?.outputs ?? {};
  for (const nodeOut of Object.values(outputs)) {
    const img = nodeOut.images?.[0];
    if (img?.filename) {
      const qs = new URLSearchParams({
        filename: img.filename,
        subfolder: img.subfolder || '',
        type: img.type || 'output',
      });
      return {
        outputUrl: `${baseUrl}/view?${qs.toString()}`,
        comparisonUrl: null,
        providerUsed: 'comfyui',
        previewNote: 'Rendered directly by live ComfyUI worker.',
      };
    }
  }

  throw new Error('ComfyUI finished without producing a retrievable media output.');
}

async function runSimulatedWorkflow(input: ComfyRunInput): Promise<ComfyRunResult> {
  const model = getModelById(input.modelId);
  const stages =
    model?.category === 'tts' || model?.category === 'sfx' || model?.category === 'lipsync'
      ? [
          { progress: 18, activeNode: 'Load Audio Encoder' },
          { progress: 44, activeNode: 'Zero-Shot Voice Conditioning' },
          { progress: 72, activeNode: 'Flow Matching Synthesis' },
          { progress: 92, activeNode: 'Muxing Stereo Master' },
        ]
      : model?.category === 'upscale'
      ? [
          { progress: 20, activeNode: 'Load Image & Tile Grid' },
          { progress: 52, activeNode: 'SUPIR Texture Recovery' },
          { progress: 84, activeNode: 'CodeFormer Detail Pass' },
          { progress: 95, activeNode: 'Color Space Calibration' },
        ]
      : [
          { progress: 15, activeNode: 'Load Checkpoint & LoRA' },
          { progress: 38, activeNode: 'CLIP & CameraCtrl Conditioning' },
          { progress: 68, activeNode: 'KSampler Denoise Pass' },
          { progress: 90, activeNode: 'VAE Decode & Export' },
        ];

  const batchIndex =
    typeof input.params?.['batchIndex'] === 'number' ? input.params['batchIndex'] : undefined;
  const stageDelay = 420 + (batchIndex ? (batchIndex - 1) * 110 : 0);

  for (const stage of stages) {
    await new Promise((r) => setTimeout(r, stageDelay));
    input.onProgress(stage);
  }

  const picked = pickSimulatedAsset(input.modelId, input.prompt, input.seed, batchIndex);
  return {
    outputUrl: picked.outputUrl,
    comparisonUrl: picked.comparisonUrl,
    providerUsed: 'simulator',
    previewNote: picked.note,
  };
}

export async function executeComfyPipeline(input: ComfyRunInput): Promise<ComfyRunResult> {
  const baseTemplate = input.customWorkflow ?? loadWorkflowTemplate(input.modelId);
  const injectedGraph = injectWorkflowParameters(baseTemplate, input);

  const health = await checkComfyHealth();
  if (health.reachable) {
    try {
      return await runLiveComfyWorkflow(injectedGraph, input);
    } catch (err) {
      console.warn(
        '[comfyClient] Live ComfyUI run failed, falling back to simulation:',
        err instanceof Error ? err.message : err
      );
    }
  }
  return runSimulatedWorkflow(input);
}

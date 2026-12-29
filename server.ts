import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { getModelById, MODELS_REGISTRY } from './src/config/models.registry.ts';
import {
  createCommunityRemix,
  createCustomAiToolRecord,
  createCustomEndpointRecord,
  createDreaminaProjectRecord,
  createGenerationJobRecord,
  createLoraModelRecord,
  createPipelineRunRecord,
  deleteCustomAiToolRecord,
  deleteCustomEndpointRecord,
  deleteDreaminaProjectRecord,
  deleteGenerationJobForUser,
  getCustomEndpointByIdForUser,
  getCustomEndpointBySlugForUser,
  getOrCreateUser,
  getStudioKeyByUserId,
  incrementCustomEndpointCalls,
  incrementDreaminaTemplateRemix,
  incrementRemixCount,
  listCommunityRemixes,
  listCustomAiToolsForUser,
  listCustomEndpointsForUser,
  listDreaminaProjectsForUser,
  listDreaminaTemplates,
  listGenerationJobsForUid,
  listHybridEventsForUser,
  listLoraModelsForUid,
  listPipelineRunsForUser,
  updateCustomEndpointRecord,
  updateDreaminaProjectRecord,
  updateGenerationJobRecord,
  updateLoraModelRecord,
  updateStudioWebhook,
  upsertStudioKey,
} from './src/db/repository.ts';
import {
  DEFAULT_AVATAR_CONFIG,
  alignClipsToBeatGrid,
  buildAutoCaptionsFromScript,
} from './src/config/dreamina.data.ts';
import {
  recommendFreeTools,
  runDnsOsint,
  runHttpHeadersOsint,
  runRdapWhoisOsint,
  runTlsOsint,
  searchHuggingFaceModels,
} from './engine/osintEngine.ts';
import { SHOWCASE_MEDIA } from './src/config/showcase.data.ts';
import {
  optionalAuth,
  requireAuth,
  requireHybridAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  checkComfyHealth,
  executeComfyPipeline,
  loadWorkflowTemplate,
  type ComfyWorkflowGraph,
} from './engine/comfyClient.ts';
import {
  checkLmStudioHealth,
  enhancePromptWithLmStudio,
  moderatePrompt,
} from './engine/llmClient.ts';
import { jobQueue } from './engine/jobQueue.ts';
import { runLoraTrainingJob } from './engine/loraTrainer.ts';
import { createStorageAdapter } from './engine/storageAdapter.ts';
import {
  generateMasterStudioKey,
  hybridEventHub,
  validateSafeWebhookUrl,
} from './engine/hybridGateway.ts';
import { buildFastApiPythonSource, buildOpenApiSpec } from './engine/openApiGenerator.ts';
import {
  DEFAULT_PIPELINE_STEPS,
  executeChainedPipeline,
  renderPromptTemplate,
} from './engine/pipelineEngine.ts';
import type { AspectRatio } from './src/config/models.registry.ts';
import type {
  CameraMotionConfig,
  CustomEndpointDTO,
  GenerationJobDTO,
  PipelineStepConfig,
  StudioMode,
} from './src/lib/studioTypes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const storageAdapter = createStorageAdapter();

const CameraConfigSchema = z
  .object({
    preset: z.enum([
      'static',
      'dolly_zoom',
      'pan_left',
      'pan_right',
      'tilt_up',
      'orbit_cw',
      'bullet_time',
      'fpv_drone',
    ]),
    intensity: z.number().min(0).max(100),
    pan: z.number().min(-10).max(10),
    tilt: z.number().min(-10).max(10),
    zoom: z.number().min(-10).max(10),
    roll: z.number().min(-10).max(10),
    speed: z.number().min(0.25).max(2.5),
  })
  .nullable()
  .optional();

const GenerateBodySchema = z.object({
  modelId: z.string().min(1).max(80),
  mode: z.enum(['cinema', 'dreamina', 'canvas', 'audio', 'lora', 'graph', 'tools', 'api']).default('cinema'),
  prompt: z.string().trim().min(2, 'Prompt musí mít alespoň 2 znaky').max(4000),
  negativePrompt: z.string().max(1000).optional().default('blurry, watermark, distortion'),
  seed: z.number().int().min(0).max(2_147_483_647).optional(),
  aspectRatio: z.enum(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']).default('16:9'),
  cameraConfig: CameraConfigSchema,
  loraId: z.string().max(120).nullable().optional(),
  loraWeight: z.number().min(0).max(2).optional().default(0.8),
  params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional().default({}),
  customWorkflow: z.record(z.string(), z.any()).nullable().optional(),
});

const EnhanceBodySchema = z.object({
  prompt: z.string().trim().min(2).max(2000),
  modelId: z.string().min(1).max(80),
  cameraConfig: CameraConfigSchema,
  styleLabel: z.string().max(120).optional(),
});

const LoraTrainBodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  triggerWord: z.string().trim().min(2).max(40),
  baseModel: z.string().min(2).max(80).default('flux-1-dev'),
  datasetCount: z.number().int().min(1).max(100).default(12),
  steps: z.number().int().min(200).max(5000).default(1200),
  learningRate: z.number().min(0.00001).max(0.01).default(0.0001),
  networkDim: z.number().int().min(4).max(128).default(16),
});

const RemixCreateBodySchema = z.object({
  title: z.string().trim().min(2).max(100),
  modelId: z.string().min(1).max(80),
  category: z.enum(['t2v', 'i2v', 'v2v', 't2i', 'inpaint', 'tts', 'sfx', 'lipsync', 'upscale', 'llm']),
  prompt: z.string().trim().min(2).max(4000),
  negativePrompt: z.string().max(1000).optional().default(''),
  seed: z.number().int().min(0).max(2_147_483_647).default(42),
  aspectRatio: z.enum(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']).default('16:9'),
  cameraConfig: CameraConfigSchema,
  mediaUrl: z.string().min(1).max(600),
  comparisonUrl: z.string().max(600).nullable().optional(),
});

const WebhookUpdateSchema = z.object({
  webhookUrl: z.string().trim().max(500).nullable(),
});

const HookEmitSchema = z.object({
  eventType: z.string().trim().min(2).max(80).default('studio.custom'),
  summary: z.string().trim().min(1).max(240).default('Ručně odeslaný hybridní event'),
});

const ChatCompletionsSchema = z.object({
  model: z.string().optional().default('lmstudio-llama3'),
  messages: z
    .array(
      z.object({
        role: z.string(),
        content: z.string(),
      })
    )
    .min(1),
});

const GatewayMediaSchema = z.object({
  model: z.string().optional(),
  prompt: z.string().trim().min(2).max(4000),
  negative_prompt: z.string().max(1000).optional().default('blurry, watermark'),
  aspect_ratio: z.enum(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']).optional().default('16:9'),
  seed: z.number().int().min(0).max(2_147_483_647).optional(),
  camera_config: CameraConfigSchema,
});

const GatewaySpeechSchema = z.object({
  model: z.string().optional().default('f5-tts'),
  input: z.string().trim().min(1).max(2000),
  emotion: z.string().optional().default('warm'),
  speed: z.number().min(0.5).max(2.0).optional().default(1.0),
});

const PipelineStepSchema = z.object({
  kind: z.enum(['text', 'image', 'video', 'audio', 'upscale']),
  modelId: z.string().trim().min(1).max(80),
});

const PipelineRunSchema = z.object({
  name: z.string().trim().min(2).max(80).optional().default('Kompletní pipeline'),
  prompt: z.string().trim().min(2, 'Prompt musí mít alespoň 2 znaky').max(4000),
  aspect_ratio: z.enum(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']).optional().default('16:9'),
  seed: z.number().int().min(0).max(2_147_483_647).optional(),
  steps: z.array(PipelineStepSchema).min(1).max(6).optional(),
});

const SLUG_REGEX = /^[a-z0-9][a-z0-9-_]{1,62}$/;

const CustomEndpointCreateSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(SLUG_REGEX, 'Slug smí obsahovat jen malá písmena, číslice, pomlčku a podtržítko (2–63 znaků).'),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional().default(''),
  targetType: z.enum(['prompt', 'image', 'video', 'audio', 'workflow', 'pipeline']).default('video'),
  modelId: z.string().trim().min(1).max(80).default('own-seedance-2.5-pro'),
  promptTemplate: z.string().trim().max(2000).optional().default('{{input}}'),
  defaultAspectRatio: z.enum(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']).optional().default('16:9'),
  pipelineSteps: z.array(PipelineStepSchema).max(6).optional().default([]),
});

const CustomEndpointPatchSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).optional(),
  targetType: z.enum(['prompt', 'image', 'video', 'audio', 'workflow', 'pipeline']).optional(),
  modelId: z.string().trim().min(1).max(80).optional(),
  promptTemplate: z.string().trim().max(2000).optional(),
  defaultAspectRatio: z.enum(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']).optional(),
  pipelineSteps: z.array(PipelineStepSchema).max(6).optional(),
  enabled: z.boolean().optional(),
});

const CustomCallSchema = z.object({
  input: z.string().max(4000).optional().default(''),
  prompt: z.string().max(4000).optional(),
  variables: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional().default({}),
  aspect_ratio: z.enum(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']).optional(),
  seed: z.number().int().min(0).max(2_147_483_647).optional(),
});

const ReplayEventSchema = z.object({
  eventType: z.string().trim().min(2).max(80),
  endpoint: z.string().trim().min(1).max(200),
  method: z.enum(['GET', 'POST', 'PATCH', 'DELETE']).optional().default('POST'),
  payloadSummary: z.string().max(240).optional().default('Znovu přehraný event'),
});

function resolveSafeBaseUrl(req: express.Request): string {
  const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const proto = rawProto === 'https' ? 'https' : 'http';
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  const safeHost = /^[a-zA-Z0-9.:-]+$/.test(rawHost) ? rawHost : 'localhost:3000';
  return `${proto}://${safeHost}`;
}

async function runCustomEndpointExecution(input: {
  endpoint: CustomEndpointDTO;
  rawInput: string;
  variables: Record<string, string | number | boolean>;
  aspectRatio?: AspectRatio;
  seed?: number;
  actor: {
    userId: number;
    uid: string;
    webhookUrl: string | null;
  };
  source: 'gateway' | 'studio';
}) {
  const started = Date.now();
  const ep = input.endpoint;
  const renderedPrompt = renderPromptTemplate(ep.promptTemplate, {
    ...input.variables,
    input: input.rawInput,
    prompt: input.rawInput,
  });
  const finalPrompt = renderedPrompt.trim() || 'Ukázková scéna OmniFrame';
  const aspectRatio = input.aspectRatio ?? ep.defaultAspectRatio;
  const seed = input.seed ?? Math.floor(Math.random() * 999_999) + 1;
  const endpointPath = `/v1/custom/${ep.slug}`;

  let resultPayload: Record<string, unknown>;
  if (ep.targetType === 'prompt') {
    const enhanced = await enhancePromptWithLmStudio({
      prompt: finalPrompt,
      modelId: ep.modelId,
    });
    resultPayload = {
      type: 'prompt',
      model: enhanced.modelUsed,
      source: enhanced.source,
      output: enhanced.enhancedPrompt,
      negative_prompt: enhanced.negativePrompt,
    };
  } else if (ep.targetType === 'pipeline') {
    const steps: PipelineStepConfig[] =
      ep.pipelineSteps && ep.pipelineSteps.length > 0 ? ep.pipelineSteps : DEFAULT_PIPELINE_STEPS;
    const pipeRun = await executeChainedPipeline({
      runId: crypto.randomUUID(),
      name: ep.name,
      prompt: finalPrompt,
      aspectRatio,
      steps,
      seed,
      actor: input.actor,
      endpointPath,
    });
    await createPipelineRunRecord({
      userId: input.actor.userId,
      name: ep.name,
      inputPrompt: finalPrompt,
      status: pipeRun.status,
      steps: pipeRun.steps,
      totalLatencyMs: pipeRun.totalLatencyMs,
      webhookStatus: input.actor.webhookUrl ? 'delivered' : 'none',
    });
    resultPayload = {
      type: 'pipeline',
      status: pipeRun.status,
      steps: pipeRun.steps,
      outputs: pipeRun.outputs,
      final_prompt: pipeRun.finalPrompt,
    };
  } else {
    const exec = await executeComfyPipeline({
      jobId: `cst-${crypto.randomUUID().slice(0, 10)}`,
      modelId: ep.modelId,
      prompt: finalPrompt,
      negativePrompt: 'blurry, watermark, distortion',
      seed,
      aspectRatio,
      params: { customSlug: ep.slug },
      onProgress: () => undefined,
    });
    resultPayload = {
      type: ep.targetType,
      model: ep.modelId,
      seed,
      provider: exec.providerUsed,
      output_url: exec.outputUrl,
      note: exec.previewNote,
      rendered_prompt: finalPrompt,
    };
  }

  const latencyMs = Date.now() - started;
  await incrementCustomEndpointCalls(ep.id);

  const event = await hybridEventHub.emit({
    userId: input.actor.userId,
    userUid: input.actor.uid,
    webhookUrl: input.actor.webhookUrl,
    eventType: `custom.${ep.slug}.completed`,
    endpoint: endpointPath,
    method: 'POST',
    source: input.source,
    statusCode: 200,
    latencyMs,
    payloadSummary: `${ep.name} (${ep.targetType} · ${ep.modelId})`,
    dispatchWebhook: Boolean(input.actor.webhookUrl),
  });

  return {
    endpoint: endpointPath,
    status: 200,
    latencyMs,
    renderedPrompt: finalPrompt,
    response: resultPayload,
    event,
  };
}

async function resolveActor(req: AuthRequest) {
  if (req.studioKeyAuth) {
    return {
      userId: req.studioKeyAuth.userId,
      uid: req.studioKeyAuth.uid,
      email: req.studioKeyAuth.email,
      webhookUrl: req.studioKeyAuth.webhookUrl,
    };
  }
  if (req.user) {
    const email = req.user.email || `${req.user.uid}@users.local`;
    const name = typeof req.user['name'] === 'string' ? req.user['name'] : undefined;
    const user = await getOrCreateUser(req.user.uid, email, name);
    const key = await getStudioKeyByUserId(user.id).catch(() => null);
    return {
      userId: user.id,
      uid: user.uid,
      email: user.email,
      webhookUrl: key?.webhookUrl ?? null,
    };
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', async (_req, res) => {
    const [comfyui, lmstudio] = await Promise.all([checkComfyHealth(), checkLmStudioHealth()]);
    const dbConfigured = Boolean(process.env['SQL_HOST'] && process.env['SQL_DB_NAME']);
    res.json({
      status: dbConfigured ? 'ok' : 'degraded',
      unlimitedMode: true,
      comfyui,
      lmstudio,
      queue: jobQueue.getStats(),
      database: {
        configured: dbConfigured,
        dialect: 'postgresql',
      },
      storage: {
        provider: storageAdapter.provider,
      },
    });
  });

  app.get('/api/models', (req, res) => {
    const category = typeof req.query['category'] === 'string' ? req.query['category'] : 'all';
    const items =
      category === 'all'
        ? MODELS_REGISTRY
        : MODELS_REGISTRY.filter((m) => m.category === category);
    res.json({ models: items, unlimitedMode: true });
  });

  app.get('/api/workflows/:modelId', (req, res) => {
    const modelId = String(req.params['modelId'] || '');
    const model = getModelById(modelId);
    if (!model) {
      return res.status(404).json({ error: 'Model nebyl v katalogu nalezen.' });
    }
    const graph = loadWorkflowTemplate(modelId);
    return res.json({
      modelId,
      templatePath: model.comfyWorkflowTemplatePath,
      workflow: graph,
    });
  });

  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@users.local`;
      const name = typeof req.user!['name'] === 'string' ? req.user!['name'] : undefined;
      const user = await getOrCreateUser(uid, email, name);
      const studioKey = await getStudioKeyByUserId(user.id).catch(() => null);
      res.json({
        user: {
          id: user.id,
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          unlimited: true,
        },
        studioKey,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Nepodařilo se načíst profil.';
      res.status(500).json({ error: message });
    }
  });

  // --- Personal Master Key Management ---
  app.get('/api/key', requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: 'Neautorizováno.' });
      const key = await getStudioKeyByUserId(actor.userId);
      return res.json({ key });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Nepodařilo se načíst osobní klíč.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/key/rotate', requireAuth, async (req: AuthRequest, res) => {
    const started = Date.now();
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: 'Neautorizováno.' });
      const generated = generateMasterStudioKey();
      const label =
        typeof req.body?.label === 'string' && req.body.label.trim().length > 0
          ? req.body.label.trim().slice(0, 60)
          : 'Hlavní osobní klíč';
      const saved = await upsertStudioKey({
        userId: actor.userId,
        label,
        keyPrefix: generated.keyPrefix,
        keyHint: generated.keyHint,
        keyHash: generated.keyHash,
      });
      await hybridEventHub.emit({
        userId: actor.userId,
        userUid: actor.uid,
        webhookUrl: saved.webhookUrl,
        eventType: 'key.rotated',
        endpoint: '/api/key/rotate',
        method: 'POST',
        source: 'studio',
        statusCode: 200,
        latencyMs: Date.now() - started,
        payloadSummary: `Vygenerován nový osobní klíč (${saved.keyHint})`,
      });
      return res.json({
        key: saved,
        rawKey: generated.rawKey,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Nepodařilo se vygenerovat osobní klíč.';
      return res.status(500).json({ error: message });
    }
  });

  app.patch('/api/key/webhook', requireAuth, async (req: AuthRequest, res) => {
    const parsed = WebhookUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Neplatná adresa webhooku.' });
    }
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: 'Neautorizováno.' });
      let safeUrl: string | null = null;
      if (parsed.data.webhookUrl && parsed.data.webhookUrl.length > 0) {
        safeUrl = await validateSafeWebhookUrl(parsed.data.webhookUrl);
      }
      const existing = await getStudioKeyByUserId(actor.userId);
      if (!existing) {
        return res.status(400).json({ error: 'Nejprve vygenerujte svůj osobní klíč.' });
      }
      const updated = await updateStudioWebhook(actor.userId, safeUrl);
      return res.json({ key: updated });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Uložení webhooku selhalo.';
      return res.status(400).json({ error: message });
    }
  });

  app.post('/api/key/test-event', requireAuth, async (req: AuthRequest, res) => {
    const started = Date.now();
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: 'Neautorizováno.' });
      const ev = await hybridEventHub.emit({
        userId: actor.userId,
        userUid: actor.uid,
        webhookUrl: actor.webhookUrl,
        eventType: 'webhook.ping',
        endpoint: '/api/key/test-event',
        method: 'POST',
        source: 'webhook',
        statusCode: 200,
        latencyMs: Date.now() - started,
        payloadSummary: 'Testovací hybridní event odeslán přes SSE a webhook.',
        dispatchWebhook: Boolean(actor.webhookUrl),
      });
      return res.json({ event: ev });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Testovací event selhal.';
      return res.status(500).json({ error: message });
    }
  });

  // --- Hybrid Server Events (SSE + History) ---
  const handleEventStream = (req: AuthRequest, res: express.Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const viewerUid = req.studioKeyAuth?.uid ?? req.user?.uid ?? null;
    const unsubscribe = hybridEventHub.subscribe((ev) => {
      if (ev.userUid && viewerUid && ev.userUid !== viewerUid) return;
      if (ev.userUid && !viewerUid) return;
      res.write(`data: ${JSON.stringify(ev)}\n\n`);
    });

    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 20_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      unsubscribe();
    });
  };

  app.get('/api/events/stream', optionalAuth, handleEventStream);
  app.get('/v1/events/stream', optionalAuth, handleEventStream);

  app.get('/api/events/history', optionalAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req).catch(() => null);
    if (actor) {
      try {
        const persisted = await listHybridEventsForUser(actor.uid, 30);
        return res.json({ events: persisted });
      } catch {
        // Fallback to live buffer
      }
    }
    return res.json({ events: hybridEventHub.getRecent(null, 20) });
  });

  // --- Unified Hybrid /v1 Gateway (authenticated via personal of_master_* key or Firebase token) ---
  app.get('/v1/models', requireHybridAuth, async (req: AuthRequest, res) => {
    const started = Date.now();
    const actor = await resolveActor(req);
    void hybridEventHub.emit({
      userId: actor?.userId ?? null,
      userUid: actor?.uid ?? null,
      eventType: 'gateway.models.list',
      endpoint: '/v1/models',
      method: 'GET',
      source: 'gateway',
      statusCode: 200,
      latencyMs: Date.now() - started,
      payloadSummary: `Vráceno ${MODELS_REGISTRY.length} modelů z jednotného katalogu.`,
    });
    res.json({
      object: 'list',
      data: MODELS_REGISTRY.map((m) => ({
        id: m.id,
        object: 'model',
        created: Math.floor(Date.now() / 1000),
        owned_by: m.provider,
        category: m.category,
        vram_tier: m.vramTier,
        cost: 0,
      })),
    });
  });

  app.post('/v1/chat/completions', requireHybridAuth, async (req: AuthRequest, res) => {
    const started = Date.now();
    const parsed = ChatCompletionsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { message: 'Neplatný požadavek chat/completions.' } });
    }
    const lastUserMessage =
      [...parsed.data.messages].reverse().find((m) => m.role === 'user')?.content ||
      parsed.data.messages[0].content;
    const enhanced = await enhancePromptWithLmStudio({
      prompt: lastUserMessage,
      modelId: parsed.data.model,
    });
    const actor = await resolveActor(req);
    void hybridEventHub.emit({
      userId: actor?.userId ?? null,
      userUid: actor?.uid ?? null,
      webhookUrl: actor?.webhookUrl ?? null,
      eventType: 'gateway.chat.completed',
      endpoint: '/v1/chat/completions',
      method: 'POST',
      source: 'gateway',
      statusCode: 200,
      latencyMs: Date.now() - started,
      payloadSummary: `Model ${parsed.data.model} -> ${enhanced.source}`,
      dispatchWebhook: Boolean(actor?.webhookUrl),
    });
    return res.json({
      id: `chatcmpl-${crypto.randomUUID().slice(0, 12)}`,
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: enhanced.modelUsed,
      choices: [
        {
          index: 0,
          message: {
            role: 'assistant',
            content: enhanced.enhancedPrompt,
          },
          finish_reason: 'stop',
        },
      ],
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    });
  });

  app.post('/v1/images/generations', requireHybridAuth, async (req: AuthRequest, res) => {
    const started = Date.now();
    const parsed = GatewayMediaSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { message: 'Neplatný požadavek images/generations.' } });
    }
    const modelId = parsed.data.model || 'flux-1-dev';
    const seed = parsed.data.seed ?? Math.floor(Math.random() * 999_999) + 1;
    const jobId = `img-${crypto.randomUUID().slice(0, 10)}`;
    const result = await executeComfyPipeline({
      jobId,
      modelId,
      prompt: parsed.data.prompt,
      negativePrompt: parsed.data.negative_prompt,
      seed,
      aspectRatio: parsed.data.aspect_ratio,
      params: {},
      onProgress: () => undefined,
    });
    const actor = await resolveActor(req);
    void hybridEventHub.emit({
      userId: actor?.userId ?? null,
      userUid: actor?.uid ?? null,
      webhookUrl: actor?.webhookUrl ?? null,
      eventType: 'gateway.image.completed',
      endpoint: '/v1/images/generations',
      method: 'POST',
      source: 'gateway',
      statusCode: 200,
      latencyMs: Date.now() - started,
      payloadSummary: `${modelId} · seed ${seed} · ${result.providerUsed}`,
      dispatchWebhook: Boolean(actor?.webhookUrl),
    });
    return res.json({
      created: Math.floor(Date.now() / 1000),
      model: modelId,
      seed,
      provider: result.providerUsed,
      data: [{ url: result.outputUrl, revised_prompt: parsed.data.prompt }],
    });
  });

  app.post('/v1/videos/generations', requireHybridAuth, async (req: AuthRequest, res) => {
    const started = Date.now();
    const parsed = GatewayMediaSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { message: 'Neplatný požadavek videos/generations.' } });
    }
    const modelId = parsed.data.model || 'own-seedance-2.5-pro';
    const seed = parsed.data.seed ?? Math.floor(Math.random() * 999_999) + 1;
    const jobId = `vid-${crypto.randomUUID().slice(0, 10)}`;
    const result = await executeComfyPipeline({
      jobId,
      modelId,
      prompt: parsed.data.prompt,
      negativePrompt: parsed.data.negative_prompt,
      seed,
      aspectRatio: parsed.data.aspect_ratio,
      cameraConfig: (parsed.data.camera_config as CameraMotionConfig | null) ?? null,
      params: {},
      onProgress: () => undefined,
    });
    const actor = await resolveActor(req);
    void hybridEventHub.emit({
      userId: actor?.userId ?? null,
      userUid: actor?.uid ?? null,
      webhookUrl: actor?.webhookUrl ?? null,
      eventType: 'gateway.video.completed',
      endpoint: '/v1/videos/generations',
      method: 'POST',
      source: 'gateway',
      statusCode: 200,
      latencyMs: Date.now() - started,
      payloadSummary: `${modelId} · seed ${seed} · ${result.providerUsed}`,
      dispatchWebhook: Boolean(actor?.webhookUrl),
    });
    return res.json({
      id: jobId,
      model: modelId,
      seed,
      provider: result.providerUsed,
      output_url: result.outputUrl,
      note: result.previewNote,
    });
  });

  app.post('/v1/audio/speech', requireHybridAuth, async (req: AuthRequest, res) => {
    const started = Date.now();
    const parsed = GatewaySpeechSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { message: 'Neplatný požadavek audio/speech.' } });
    }
    const jobId = `aud-${crypto.randomUUID().slice(0, 10)}`;
    const result = await executeComfyPipeline({
      jobId,
      modelId: parsed.data.model,
      prompt: `[${parsed.data.emotion}] ${parsed.data.input}`,
      negativePrompt: '',
      seed: 101,
      aspectRatio: '1:1',
      params: { speed: parsed.data.speed, emotion: parsed.data.emotion },
      onProgress: () => undefined,
    });
    const actor = await resolveActor(req);
    void hybridEventHub.emit({
      userId: actor?.userId ?? null,
      userUid: actor?.uid ?? null,
      webhookUrl: actor?.webhookUrl ?? null,
      eventType: 'gateway.audio.completed',
      endpoint: '/v1/audio/speech',
      method: 'POST',
      source: 'gateway',
      statusCode: 200,
      latencyMs: Date.now() - started,
      payloadSummary: `${parsed.data.model} · ${parsed.data.emotion}`,
      dispatchWebhook: Boolean(actor?.webhookUrl),
    });
    return res.json({
      id: jobId,
      model: parsed.data.model,
      provider: result.providerUsed,
      preview_url: result.outputUrl,
      note: result.previewNote,
    });
  });

  app.post('/v1/workflows/run', requireHybridAuth, async (req: AuthRequest, res) => {
    const started = Date.now();
    const workflow = req.body?.workflow as ComfyWorkflowGraph | undefined;
    if (!workflow || typeof workflow !== 'object') {
      return res.status(400).json({ error: 'Chybí objekt workflow JSON.' });
    }
    const jobId = `wf-${crypto.randomUUID().slice(0, 10)}`;
    const result = await executeComfyPipeline({
      jobId,
      modelId: String(req.body?.modelId || 'flux-1-dev'),
      prompt: String(req.body?.prompt || 'ComfyUI custom graph execution'),
      negativePrompt: '',
      seed: Number(req.body?.seed || 42),
      aspectRatio: '16:9',
      params: {},
      customWorkflow: workflow,
      onProgress: () => undefined,
    });
    const actor = await resolveActor(req);
    void hybridEventHub.emit({
      userId: actor?.userId ?? null,
      userUid: actor?.uid ?? null,
      webhookUrl: actor?.webhookUrl ?? null,
      eventType: 'gateway.workflow.completed',
      endpoint: '/v1/workflows/run',
      method: 'POST',
      source: 'gateway',
      statusCode: 200,
      latencyMs: Date.now() - started,
      payloadSummary: `Custom ComfyUI graph (${Object.keys(workflow).length} uzlů)`,
      dispatchWebhook: Boolean(actor?.webhookUrl),
    });
    return res.json({ id: jobId, outputUrl: result.outputUrl, provider: result.providerUsed });
  });

  app.post('/v1/hooks/emit', requireHybridAuth, async (req: AuthRequest, res) => {
    const started = Date.now();
    const parsed = HookEmitSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Neplatný payload webhook eventu.' });
    }
    const actor = await resolveActor(req);
    const ev = await hybridEventHub.emit({
      userId: actor?.userId ?? null,
      userUid: actor?.uid ?? null,
      webhookUrl: actor?.webhookUrl ?? null,
      eventType: parsed.data.eventType,
      endpoint: '/v1/hooks/emit',
      method: 'POST',
      source: 'webhook',
      statusCode: 200,
      latencyMs: Date.now() - started,
      payloadSummary: parsed.data.summary,
      dispatchWebhook: Boolean(actor?.webhookUrl),
    });
    return res.json({ event: ev });
  });

  // --- Event Replay ---
  app.post('/api/events/replay', requireAuth, async (req: AuthRequest, res) => {
    const started = Date.now();
    const parsed = ReplayEventSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Neplatná data eventu pro opakované odeslání.' });
    }
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: 'Neautorizováno.' });
    const ev = await hybridEventHub.emit({
      userId: actor.userId,
      userUid: actor.uid,
      webhookUrl: actor.webhookUrl,
      eventType: `${parsed.data.eventType}.replay`,
      endpoint: parsed.data.endpoint,
      method: parsed.data.method,
      source: 'webhook',
      statusCode: 200,
      latencyMs: Date.now() - started,
      payloadSummary: `[Replay] ${parsed.data.payloadSummary}`,
      dispatchWebhook: Boolean(actor.webhookUrl),
    });
    return res.json({ event: ev });
  });

  // --- Dynamic OpenAPI 3.1 JSON & FastAPI Python Export ---
  const sendOpenApiSpec = async (req: AuthRequest, res: express.Response) => {
    const actor = await resolveActor(req).catch(() => null);
    const customList = actor ? await listCustomEndpointsForUser(actor.userId).catch(() => []) : [];
    const spec = buildOpenApiSpec({
      baseUrl: resolveSafeBaseUrl(req),
      customEndpoints: customList,
    });
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.json(spec);
  };

  app.get('/openapi.json', optionalAuth, sendOpenApiSpec);
  app.get('/v1/openapi.json', optionalAuth, sendOpenApiSpec);

  app.get('/v1/export/fastapi.py', optionalAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req).catch(() => null);
    const customList = actor ? await listCustomEndpointsForUser(actor.userId).catch(() => []) : [];
    const py = buildFastApiPythonSource({
      baseUrl: resolveSafeBaseUrl(req),
      customEndpoints: customList,
    });
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="omniframe_fastapi.py"');
    return res.send(py);
  });

  // --- Custom Endpoints Manager (/api/custom-endpoints) & Dynamic /v1/custom/:slug ---
  app.get('/api/custom-endpoints', requireHybridAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: 'Neautorizováno.' });
    try {
      const endpoints = await listCustomEndpointsForUser(actor.userId);
      return res.json({ endpoints });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Nepodařilo se načíst endpointy.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/custom-endpoints', requireHybridAuth, async (req: AuthRequest, res) => {
    const parsed = CustomEndpointCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Neplatné parametry nového endpointu.',
      });
    }
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: 'Neautorizováno.' });
    try {
      const created = await createCustomEndpointRecord({
        userId: actor.userId,
        slug: parsed.data.slug,
        name: parsed.data.name,
        description: parsed.data.description,
        targetType: parsed.data.targetType,
        modelId: parsed.data.modelId,
        promptTemplate: parsed.data.promptTemplate,
        defaultAspectRatio: parsed.data.defaultAspectRatio,
        pipelineSteps: parsed.data.pipelineSteps,
      });
      void hybridEventHub.emit({
        userId: actor.userId,
        userUid: actor.uid,
        eventType: 'endpoint.created',
        endpoint: `/v1/custom/${created.slug}`,
        method: 'POST',
        source: 'studio',
        statusCode: 201,
        latencyMs: 0,
        payloadSummary: `Vytvořen vlastní endpoint ${created.name}`,
      });
      return res.status(201).json({ endpoint: created });
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE_SLUG') {
        return res.status(409).json({ error: 'Endpoint s tímto slugem už existuje.' });
      }
      const message = err instanceof Error ? err.message : 'Uložení endpointu selhalo.';
      return res.status(500).json({ error: message });
    }
  });

  app.patch('/api/custom-endpoints/:id', requireHybridAuth, async (req: AuthRequest, res) => {
    const id = String(req.params['id'] || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return res.status(400).json({ error: 'Neplatné ID endpointu.' });
    }
    const parsed = CustomEndpointPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Neplatné změny endpointu.' });
    }
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: 'Neautorizováno.' });
    try {
      const updated = await updateCustomEndpointRecord(actor.userId, id, parsed.data);
      if (!updated) {
        return res.status(404).json({ error: 'Endpoint nenalezen.' });
      }
      return res.json({ endpoint: updated });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Úprava endpointu selhala.';
      return res.status(500).json({ error: message });
    }
  });

  app.delete('/api/custom-endpoints/:id', requireHybridAuth, async (req: AuthRequest, res) => {
    const id = String(req.params['id'] || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return res.status(400).json({ error: 'Neplatné ID endpointu.' });
    }
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: 'Neautorizováno.' });
    try {
      const removed = await deleteCustomEndpointRecord(actor.userId, id);
      if (!removed) {
        return res.status(404).json({ error: 'Endpoint nenalezen.' });
      }
      return res.json({ deleted: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Smazání endpointu selhalo.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/custom-endpoints/:id/test', requireHybridAuth, async (req: AuthRequest, res) => {
    const id = String(req.params['id'] || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return res.status(400).json({ error: 'Neplatné ID endpointu.' });
    }
    const parsed = CustomCallSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Neplatná testovací data.' });
    }
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: 'Neautorizováno.' });
    const ep = await getCustomEndpointByIdForUser(actor.userId, id);
    if (!ep) return res.status(404).json({ error: 'Endpoint nenalezen.' });

    try {
      const result = await runCustomEndpointExecution({
        endpoint: ep,
        rawInput: parsed.data.input || parsed.data.prompt || 'Ukázková scéna při soumraku',
        variables: parsed.data.variables,
        aspectRatio: parsed.data.aspect_ratio,
        seed: parsed.data.seed,
        actor,
        source: 'studio',
      });
      return res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Testovací volání selhalo.';
      return res.status(500).json({ error: message });
    }
  });

  app.get('/v1/custom', requireHybridAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: 'Neautorizováno.' });
    const endpoints = await listCustomEndpointsForUser(actor.userId);
    return res.json({
      object: 'list',
      data: endpoints.filter((e) => e.enabled).map((e) => ({
        slug: e.slug,
        path: `/v1/custom/${e.slug}`,
        name: e.name,
        targetType: e.targetType,
        modelId: e.modelId,
        callCount: e.callCount,
      })),
    });
  });

  app.post('/v1/custom/:slug', requireHybridAuth, async (req: AuthRequest, res) => {
    const slug = String(req.params['slug'] || '').toLowerCase();
    if (!SLUG_REGEX.test(slug)) {
      return res.status(400).json({ error: 'Neplatný slug endpointu.' });
    }
    const parsed = CustomCallSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Neplatný požadavek.' });
    }
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: 'Neautorizováno.' });
    const ep = await getCustomEndpointBySlugForUser(actor.userId, slug);
    if (!ep || !ep.enabled) {
      return res.status(404).json({ error: `Aktivní endpoint /v1/custom/${slug} nebyl nalezen.` });
    }
    try {
      const result = await runCustomEndpointExecution({
        endpoint: ep,
        rawInput: parsed.data.input || parsed.data.prompt || '',
        variables: parsed.data.variables,
        aspectRatio: parsed.data.aspect_ratio,
        seed: parsed.data.seed,
        actor,
        source: 'gateway',
      });
      return res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Spuštění custom endpointu selhalo.';
      return res.status(500).json({ error: message });
    }
  });

  // --- Single-Call Multi-Step Pipeline Chaining ---
  const handlePipelineRun = async (req: AuthRequest, res: express.Response) => {
    const parsed = PipelineRunSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Neplatné zadání pipeline.',
      });
    }
    const actor = await resolveActor(req).catch(() => null);
    const steps: PipelineStepConfig[] =
      parsed.data.steps && parsed.data.steps.length > 0 ? parsed.data.steps : DEFAULT_PIPELINE_STEPS;
    const runId = crypto.randomUUID();
    const result = await executeChainedPipeline({
      runId,
      name: parsed.data.name,
      prompt: parsed.data.prompt,
      aspectRatio: parsed.data.aspect_ratio,
      steps,
      seed: parsed.data.seed,
      actor,
      endpointPath: req.path,
    });

    const persisted = await createPipelineRunRecord({
      userId: actor?.userId ?? null,
      name: parsed.data.name,
      inputPrompt: parsed.data.prompt,
      status: result.status,
      steps: result.steps,
      totalLatencyMs: result.totalLatencyMs,
      webhookStatus: actor?.webhookUrl ? 'delivered' : 'none',
    });

    return res.status(result.status === 'completed' ? 200 : 400).json({
      run: persisted ?? {
        id: runId,
        name: parsed.data.name,
        inputPrompt: parsed.data.prompt,
        status: result.status,
        steps: result.steps,
        totalLatencyMs: result.totalLatencyMs,
        webhookStatus: 'none',
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
      },
      outputs: result.outputs,
      finalPrompt: result.finalPrompt,
      error: result.error ?? null,
    });
  };

  app.post('/v1/pipelines/run', requireHybridAuth, handlePipelineRun);
  app.post('/api/pipelines/run', optionalAuth, handlePipelineRun);

  app.get('/api/pipelines/history', requireAuth, async (req: AuthRequest, res) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: 'Neautorizováno.' });
    try {
      const runs = await listPipelineRunsForUser(actor.userId, 20);
      return res.json({ runs });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Nepodařilo se načíst historii pipeline.';
      return res.status(500).json({ error: message });
    }
  });

  // --- Studio Prompt Enhancer ---
  app.post('/api/prompt/enhance', optionalAuth, async (req: AuthRequest, res) => {
    const started = Date.now();
    const parsed = EnhanceBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Neplatný požadavek na vylepšení promptu.' });
    }
    try {
      const enhanced = await enhancePromptWithLmStudio({
        prompt: parsed.data.prompt,
        modelId: parsed.data.modelId,
        cameraConfig: (parsed.data.cameraConfig as CameraMotionConfig | null) ?? null,
        styleLabel: parsed.data.styleLabel,
      });
      const actor = await resolveActor(req).catch(() => null);
      void hybridEventHub.emit({
        userId: actor?.userId ?? null,
        userUid: actor?.uid ?? null,
        eventType: 'prompt.enhanced',
        endpoint: '/api/prompt/enhance',
        method: 'POST',
        source: 'studio',
        statusCode: 200,
        latencyMs: Date.now() - started,
        payloadSummary: `${parsed.data.modelId} (${enhanced.source})`,
      });
      return res.json(enhanced);
    } catch (err) {
      console.error('Prompt enhance failed:', err);
      return res.status(500).json({ error: 'Vylepšení promptu selhalo.' });
    }
  });

  // --- Live Job Progress SSE ---
  app.get('/api/jobs/stream', optionalAuth, (req: AuthRequest, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const viewerUid = req.studioKeyAuth?.uid ?? req.user?.uid ?? null;
    const unsubscribe = jobQueue.subscribe((evt) => {
      if (evt.userUid && viewerUid && evt.userUid !== viewerUid) return;
      if (evt.userUid && !viewerUid) return;
      res.write(`data: ${JSON.stringify(evt)}\n\n`);
    });

    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 20_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      unsubscribe();
    });
  });

  app.get('/api/jobs', requireAuth, async (req: AuthRequest, res) => {
    try {
      const jobs = await listGenerationJobsForUid(req.user!.uid, 30);
      res.json({ jobs });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Nepodařilo se načíst historii generování.';
      res.status(500).json({ error: message });
    }
  });

  // Unlimited Free Generation Endpoint (no credit deductions)
  app.post('/api/jobs/generate', optionalAuth, async (req: AuthRequest, res) => {
    const started = Date.now();
    const parsed = GenerateBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Neplatné parametry generování.',
        details: parsed.error.flatten(),
      });
    }

    const input = parsed.data;
    const model = getModelById(input.modelId);
    if (!model) {
      return res.status(404).json({ error: 'Neznámý model.' });
    }

    const safety = await moderatePrompt(input.prompt);
    if (!safety.safe) {
      return res.status(400).json({
        error: safety.reason || 'Prompt byl zablokován bezpečnostním filtrem.',
      });
    }

    const seed = input.seed ?? Math.floor(Math.random() * 999_999) + 1;
    const cameraConfig = (input.cameraConfig as CameraMotionConfig | null) ?? null;
    const actor = await resolveActor(req).catch(() => null);

    if (actor) {
      try {
        const job = await createGenerationJobRecord({
          userId: actor.userId,
          modelId: model.id,
          mode: input.mode as StudioMode,
          category: model.category,
          prompt: input.prompt,
          negativePrompt: input.negativePrompt,
          seed,
          aspectRatio: input.aspectRatio,
          creditCost: 0,
          cameraConfig,
          loraId: input.loraId ?? null,
          loraWeight: input.loraWeight,
          params: input.params,
          providerUsed: 'simulator',
        });

        jobQueue.enqueue(
          job.id,
          actor.uid,
          async () => {
            await updateGenerationJobRecord(job.id, {
              status: 'processing',
              progress: 10,
              activeNode: 'Spouštím pipeline',
            });
            jobQueue.publish({
              jobId: job.id,
              userUid: actor.uid,
              status: 'processing',
              progress: 10,
              activeNode: 'Spouštím pipeline',
            });

            const result = await executeComfyPipeline({
              jobId: job.id,
              modelId: model.id,
              prompt: input.prompt,
              negativePrompt: input.negativePrompt,
              seed,
              aspectRatio: input.aspectRatio,
              cameraConfig,
              loraId: input.loraId ?? null,
              loraWeight: input.loraWeight,
              params: input.params,
              customWorkflow: (input.customWorkflow as ComfyWorkflowGraph | null) ?? null,
              onProgress: (upd) => {
                jobQueue.publish({
                  jobId: job.id,
                  userUid: actor.uid,
                  status: 'processing',
                  progress: upd.progress,
                  activeNode: upd.activeNode,
                });
              },
            });

            await updateGenerationJobRecord(job.id, {
              status: 'completed',
              progress: 100,
              activeNode: 'Hotovo',
              outputUrl: result.outputUrl,
              comparisonUrl: result.comparisonUrl,
              previewNote: result.previewNote,
              providerUsed: result.providerUsed,
              completedAt: new Date(),
            });

            jobQueue.publish({
              jobId: job.id,
              userUid: actor.uid,
              status: 'completed',
              progress: 100,
              activeNode: 'Hotovo',
              outputUrl: result.outputUrl,
              comparisonUrl: result.comparisonUrl,
              previewNote: result.previewNote,
              providerUsed: result.providerUsed,
            });

            void hybridEventHub.emit({
              userId: actor.userId,
              userUid: actor.uid,
              webhookUrl: actor.webhookUrl,
              eventType: `job.${model.category}.completed`,
              endpoint: '/api/jobs/generate',
              method: 'POST',
              source: 'studio',
              statusCode: 200,
              latencyMs: Date.now() - started,
              payloadSummary: `${model.shortName} · seed ${seed}`,
              dispatchWebhook: Boolean(actor.webhookUrl),
            });
          },
          {
            maxRetries: 1,
            onFinalError: async (finalErr) => {
              await updateGenerationJobRecord(job.id, {
                status: 'failed',
                progress: 0,
                activeNode: 'Chyba',
                errorMessage: finalErr.message,
              }).catch(() => undefined);
            },
          }
        );

        return res.status(202).json({ job, persisted: true, unlimited: true });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Nepodařilo se zařadit úlohu.';
        return res.status(500).json({ error: message });
      }
    }

    const guestJobId = `guest-${crypto.randomUUID()}`;
    const guestJob: GenerationJobDTO = {
      id: guestJobId,
      modelId: model.id,
      mode: input.mode as StudioMode,
      category: model.category,
      status: 'queued',
      progress: 0,
      activeNode: 'Ve frontě',
      prompt: input.prompt,
      negativePrompt: input.negativePrompt,
      seed,
      aspectRatio: input.aspectRatio,
      creditCost: 0,
      cameraConfig,
      loraId: input.loraId ?? null,
      loraWeight: input.loraWeight,
      params: input.params,
      outputUrl: null,
      comparisonUrl: null,
      previewNote: null,
      providerUsed: 'simulator',
      errorMessage: null,
      createdAt: new Date().toISOString(),
      completedAt: null,
    };

    jobQueue.enqueue(guestJobId, null, async () => {
      const result = await executeComfyPipeline({
        jobId: guestJobId,
        modelId: model.id,
        prompt: input.prompt,
        negativePrompt: input.negativePrompt,
        seed,
        aspectRatio: input.aspectRatio,
        cameraConfig,
        loraId: input.loraId ?? null,
        loraWeight: input.loraWeight,
        params: input.params,
        customWorkflow: (input.customWorkflow as ComfyWorkflowGraph | null) ?? null,
        onProgress: (upd) => {
          jobQueue.publish({
            jobId: guestJobId,
            userUid: null,
            status: 'processing',
            progress: upd.progress,
            activeNode: upd.activeNode,
          });
        },
      });
      jobQueue.publish({
        jobId: guestJobId,
        userUid: null,
        status: 'completed',
        progress: 100,
        activeNode: 'Hotovo',
        outputUrl: result.outputUrl,
        comparisonUrl: result.comparisonUrl,
        previewNote: result.previewNote,
        providerUsed: result.providerUsed,
      });
      void hybridEventHub.emit({
        userId: null,
        userUid: null,
        eventType: `job.${model.category}.completed`,
        endpoint: '/api/jobs/generate',
        method: 'POST',
        source: 'studio',
        statusCode: 200,
        latencyMs: Date.now() - started,
        payloadSummary: `${model.shortName} · seed ${seed}`,
      });
    });

    return res.status(202).json({ job: guestJob, persisted: false, unlimited: true });
  });

  // Unlimited Free Batch Generation Endpoint (1–8 variants, random or incremental seed offsets)
  app.post('/api/jobs/batch', optionalAuth, async (req: AuthRequest, res) => {
    const started = Date.now();
    const BatchSchema = GenerateBodySchema.extend({
      count: z.number().int().min(1).max(8).default(4),
      randomizeSeeds: z.boolean().optional().default(true),
      seedMode: z.enum(['random', 'incremental']).optional(),
      seedStep: z.number().int().min(1).max(100_000).optional().default(1),
    });
    const parsed = BatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Neplatné parametry dávkového generování.',
        details: parsed.error.flatten(),
      });
    }

    const input = parsed.data;
    const model = getModelById(input.modelId);
    if (!model) {
      return res.status(404).json({ error: 'Neznámý model.' });
    }

    const safety = await moderatePrompt(input.prompt);
    if (!safety.safe) {
      return res.status(400).json({
        error: safety.reason || 'Prompt byl zablokován bezpečnostním filtrem.',
      });
    }

    const cameraConfig = (input.cameraConfig as CameraMotionConfig | null) ?? null;
    const actor = await resolveActor(req).catch(() => null);
    const batchId = `batch-${crypto.randomUUID().slice(0, 10)}`;
    const resolvedSeedMode = input.seedMode ?? (input.randomizeSeeds ? 'random' : 'incremental');
    const baseSeed = input.seed ?? crypto.randomInt(1000, 999_999);
    const step = Math.max(1, input.seedStep);

    // Generate distinct seeds per variant (random or incremental offset)
    const seeds: number[] = [];
    if (resolvedSeedMode === 'incremental') {
      for (let i = 0; i < input.count; i += 1) {
        seeds.push((baseSeed + i * step) % 2_147_483_647);
      }
    } else {
      const seenSeeds = new Set<number>();
      while (seeds.length < input.count) {
        const candidate = crypto.randomInt(1000, 999_999_999);
        if (!seenSeeds.has(candidate)) {
          seenSeeds.add(candidate);
          seeds.push(candidate);
        }
      }
    }

    const createdJobs: GenerationJobDTO[] = [];

    for (let i = 0; i < seeds.length; i += 1) {
      const variantSeed = seeds[i];
      const batchIndex = i + 1;
      const variantParams: Record<string, string | number | boolean> = {
        ...input.params,
        batchId,
        batchIndex,
        batchSize: input.count,
      };

      if (actor) {
        try {
          const job = await createGenerationJobRecord({
            userId: actor.userId,
            modelId: model.id,
            mode: input.mode as StudioMode,
            category: model.category,
            prompt: input.prompt,
            negativePrompt: input.negativePrompt,
            seed: variantSeed,
            aspectRatio: input.aspectRatio,
            creditCost: 0,
            cameraConfig,
            loraId: input.loraId ?? null,
            loraWeight: input.loraWeight,
            params: variantParams,
            providerUsed: 'simulator',
          });
          createdJobs.push(job);

          jobQueue.enqueue(
            job.id,
            actor.uid,
            async () => {
              await updateGenerationJobRecord(job.id, {
                status: 'processing',
                progress: 10,
                activeNode: `Varianta #${batchIndex}`,
              });
              jobQueue.publish({
                jobId: job.id,
                userUid: actor.uid,
                status: 'processing',
                progress: 10,
                activeNode: `Varianta #${batchIndex}`,
              });

              const result = await executeComfyPipeline({
                jobId: job.id,
                modelId: model.id,
                prompt: input.prompt,
                negativePrompt: input.negativePrompt,
                seed: variantSeed,
                aspectRatio: input.aspectRatio,
                cameraConfig,
                loraId: input.loraId ?? null,
                loraWeight: input.loraWeight,
                params: variantParams,
                customWorkflow: (input.customWorkflow as ComfyWorkflowGraph | null) ?? null,
                onProgress: (upd) => {
                  jobQueue.publish({
                    jobId: job.id,
                    userUid: actor.uid,
                    status: 'processing',
                    progress: upd.progress,
                    activeNode: upd.activeNode,
                  });
                },
              });

              await updateGenerationJobRecord(job.id, {
                status: 'completed',
                progress: 100,
                activeNode: 'Hotovo',
                outputUrl: result.outputUrl,
                comparisonUrl: result.comparisonUrl,
                previewNote: result.previewNote,
                providerUsed: result.providerUsed,
                completedAt: new Date(),
              });

              jobQueue.publish({
                jobId: job.id,
                userUid: actor.uid,
                status: 'completed',
                progress: 100,
                activeNode: 'Hotovo',
                outputUrl: result.outputUrl,
                comparisonUrl: result.comparisonUrl,
                previewNote: result.previewNote,
                providerUsed: result.providerUsed,
              });

              void hybridEventHub.emit({
                userId: actor.userId,
                userUid: actor.uid,
                webhookUrl: actor.webhookUrl,
                eventType: `job.batch.variant.completed`,
                endpoint: '/api/jobs/batch',
                method: 'POST',
                source: 'studio',
                statusCode: 200,
                latencyMs: Date.now() - started,
                payloadSummary: `${model.shortName} · varianta #${batchIndex}/${input.count} · seed ${variantSeed}`,
                dispatchWebhook: batchIndex === input.count && Boolean(actor.webhookUrl),
              });
            },
            {
              maxRetries: 1,
              onFinalError: async (finalErr) => {
                await updateGenerationJobRecord(job.id, {
                  status: 'failed',
                  progress: 0,
                  activeNode: 'Chyba',
                  errorMessage: finalErr.message,
                }).catch(() => undefined);
              },
            }
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Nepodařilo se zařadit dávku.';
          return res.status(500).json({ error: message });
        }
      } else {
        const guestJobId = `guest-${crypto.randomUUID()}`;
        const guestJob: GenerationJobDTO = {
          id: guestJobId,
          modelId: model.id,
          mode: input.mode as StudioMode,
          category: model.category,
          status: 'queued',
          progress: 0,
          activeNode: `Ve frontě #${batchIndex}`,
          prompt: input.prompt,
          negativePrompt: input.negativePrompt,
          seed: variantSeed,
          aspectRatio: input.aspectRatio,
          creditCost: 0,
          cameraConfig,
          loraId: input.loraId ?? null,
          loraWeight: input.loraWeight,
          params: variantParams,
          outputUrl: null,
          comparisonUrl: null,
          previewNote: null,
          providerUsed: 'simulator',
          errorMessage: null,
          createdAt: new Date().toISOString(),
          completedAt: null,
        };
        createdJobs.push(guestJob);

        jobQueue.enqueue(guestJobId, null, async () => {
          const result = await executeComfyPipeline({
            jobId: guestJobId,
            modelId: model.id,
            prompt: input.prompt,
            negativePrompt: input.negativePrompt,
            seed: variantSeed,
            aspectRatio: input.aspectRatio,
            cameraConfig,
            loraId: input.loraId ?? null,
            loraWeight: input.loraWeight,
            params: variantParams,
            customWorkflow: (input.customWorkflow as ComfyWorkflowGraph | null) ?? null,
            onProgress: (upd) => {
              jobQueue.publish({
                jobId: guestJobId,
                userUid: null,
                status: 'processing',
                progress: upd.progress,
                activeNode: upd.activeNode,
              });
            },
          });
          jobQueue.publish({
            jobId: guestJobId,
            userUid: null,
            status: 'completed',
            progress: 100,
            activeNode: 'Hotovo',
            outputUrl: result.outputUrl,
            comparisonUrl: result.comparisonUrl,
            previewNote: result.previewNote,
            providerUsed: result.providerUsed,
          });
          void hybridEventHub.emit({
            userId: null,
            userUid: null,
            eventType: `job.batch.variant.completed`,
            endpoint: '/api/jobs/batch',
            method: 'POST',
            source: 'studio',
            statusCode: 200,
            latencyMs: Date.now() - started,
            payloadSummary: `${model.shortName} · varianta #${batchIndex}/${input.count} · seed ${variantSeed}`,
          });
        });
      }
    }

    void hybridEventHub.emit({
      userId: actor?.userId ?? null,
      userUid: actor?.uid ?? null,
      eventType: 'job.batch.started',
      endpoint: '/api/jobs/batch',
      method: 'POST',
      source: 'studio',
      statusCode: 202,
      latencyMs: Date.now() - started,
      payloadSummary: `${model.shortName} · ${input.count} varianty (${seeds.join(', ')})`,
    });

    return res.status(202).json({
      batchId,
      count: input.count,
      seedMode: resolvedSeedMode,
      seedStep: step,
      seeds,
      jobs: createdJobs,
      persisted: Boolean(actor),
      unlimited: true,
    });
  });

  app.delete('/api/jobs/:id', optionalAuth, async (req: AuthRequest, res) => {
    const id = String(req.params['id'] || '');
    if (id.startsWith('guest-')) {
      return res.json({ deleted: true, persisted: false });
    }
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return res.status(400).json({ error: 'Neplatné ID úlohy.' });
    }
    const actor = await resolveActor(req).catch(() => null);
    if (!actor) {
      return res.status(401).json({ error: 'Pro trvalé smazání se přihlaste.' });
    }
    try {
      const removed = await deleteGenerationJobForUser(actor.userId, id);
      if (!removed) {
        return res.status(404).json({ error: 'Úloha nebyla nalezena.' });
      }
      return res.json({ deleted: true, persisted: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Smazání úlohy selhalo.';
      return res.status(500).json({ error: message });
    }
  });

  // --- LoRA Training ---
  app.get('/api/lora', requireAuth, async (req: AuthRequest, res) => {
    try {
      const items = await listLoraModelsForUid(req.user!.uid);
      res.json({ loras: items });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Nepodařilo se načíst modely LoRA.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/lora/train', requireAuth, async (req: AuthRequest, res) => {
    const parsed = LoraTrainBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Neplatná konfigurace tréninku LoRA.' });
    }
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: 'Neautorizováno.' });

      const record = await createLoraModelRecord({
        userId: actor.userId,
        name: parsed.data.name,
        triggerWord: parsed.data.triggerWord,
        baseModel: parsed.data.baseModel,
        datasetCount: parsed.data.datasetCount,
        steps: parsed.data.steps,
        learningRate: parsed.data.learningRate,
        networkDim: parsed.data.networkDim,
      });

      void runLoraTrainingJob({
        loraId: record.id,
        name: record.name,
        triggerWord: record.triggerWord,
        baseModel: record.baseModel,
        datasetCount: record.datasetCount,
        steps: record.steps,
        learningRate: record.learningRate,
        networkDim: record.networkDim,
        onProgress: (upd) => {
          void updateLoraModelRecord(record.id, {
            status: upd.status,
            progress: upd.progress,
            artifactUrl: upd.artifactUrl ?? null,
          }).catch(() => undefined);
          if (upd.status === 'completed') {
            void hybridEventHub.emit({
              userId: actor.userId,
              userUid: actor.uid,
              webhookUrl: actor.webhookUrl,
              eventType: 'lora.training.completed',
              endpoint: '/api/lora/train',
              method: 'POST',
              source: 'studio',
              statusCode: 200,
              latencyMs: 0,
              payloadSummary: `LoRA ${record.name} (${record.triggerWord}) připravena.`,
              dispatchWebhook: Boolean(actor.webhookUrl),
            });
          }
        },
      });

      return res.status(202).json({ lora: record });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Spuštění tréninku LoRA selhalo.';
      return res.status(500).json({ error: message });
    }
  });

  // --- Community Explore & Remix Gallery ---
  app.get('/api/community/remixes', async (_req, res) => {
    try {
      const remixes = await listCommunityRemixes(24);
      res.json({ remixes });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Nepodařilo se načíst galerii.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/community/remixes', requireAuth, async (req: AuthRequest, res) => {
    const parsed = RemixCreateBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Neplatný návrh do galerie.' });
    }
    try {
      const email = req.user!.email || `${req.user!.uid}@users.local`;
      const displayName =
        (typeof req.user!['name'] === 'string' && req.user!['name']) ||
        email.split('@')[0] ||
        'Tvůrce';
      const user = await getOrCreateUser(req.user!.uid, email, displayName);
      const created = await createCommunityRemix({
        authorUid: user.uid,
        authorName: user.displayName,
        title: parsed.data.title,
        modelId: parsed.data.modelId,
        category: parsed.data.category,
        prompt: parsed.data.prompt,
        negativePrompt: parsed.data.negativePrompt,
        seed: parsed.data.seed,
        aspectRatio: parsed.data.aspectRatio,
        cameraConfig: (parsed.data.cameraConfig as CameraMotionConfig | null) ?? null,
        mediaUrl: parsed.data.mediaUrl,
        comparisonUrl: parsed.data.comparisonUrl ?? null,
      });
      res.status(201).json({ remix: created });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Publikace selhala.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/community/remixes/:id/remix', async (req, res) => {
    const id = String(req.params['id'] || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return res.json({ remixCount: null });
    }
    try {
      const remixCount = await incrementRemixCount(id);
      return res.json({ remixCount });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Aktualizace počítadla selhala.';
      return res.status(500).json({ error: message });
    }
  });

  // --- Dreamina Studio (CapCut Clone) Endpoints ---
  const DreaminaClipSchema = z.object({
    id: z.string().min(1).max(120),
    label: z.string().min(1).max(120),
    mediaUrl: z.string().min(1).max(2000),
    startSec: z.number().min(0).max(600),
    durationSec: z.number().min(0.4).max(120),
    speed: z.number().min(0.25).max(4).default(1),
    volume: z.number().min(0).max(2).default(0.8),
    filter: z.enum(['none', 'cinematic', 'vintage', 'bw', 'vibrant', 'warm']).default('none'),
    transition: z.enum(['cut', 'fade', 'zoom', 'slide', 'flash']).default('cut'),
    modelId: z.string().max(80).default('own-seedance-2.5-pro'),
    prompt: z.string().max(2000).default(''),
    seed: z.number().int().min(0).max(2_147_483_647).default(42),
    beatLocked: z.boolean().optional(),
  });

  const DreaminaAudioSchema = z.object({
    id: z.string().min(1).max(120),
    label: z.string().min(1).max(120),
    kind: z.enum(['music', 'voiceover', 'sfx']).default('music'),
    startSec: z.number().min(0).max(600),
    durationSec: z.number().min(0.4).max(600),
    volume: z.number().min(0).max(2).default(0.8),
    bpm: z.number().int().min(60).max(200).default(120),
    muted: z.boolean().default(false),
  });

  const DreaminaCaptionSchema = z.object({
    id: z.string().min(1).max(120),
    text: z.string().min(1).max(240),
    startSec: z.number().min(0).max(600),
    endSec: z.number().min(0.1).max(600),
    style: z.enum(['bold_pop', 'minimal', 'neon_glow', 'karaoke']).default('karaoke'),
    position: z.enum(['bottom', 'center', 'top']).default('bottom'),
    color: z.string().max(20).default('#F59E0B'),
  });

  const DreaminaMotionStrokeSchema = z.object({
    id: z.string().min(1).max(120),
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
    dx: z.number().min(-100).max(100),
    dy: z.number().min(-100).max(100),
    radius: z.number().min(2).max(40),
    strength: z.number().min(0).max(2),
  });

  const DreaminaAvatarSchema = z.object({
    enabled: z.boolean().default(false),
    avatarName: z.string().max(80).default(DEFAULT_AVATAR_CONFIG.avatarName),
    voiceStyle: z.string().max(120).default(DEFAULT_AVATAR_CONFIG.voiceStyle),
    script: z.string().max(2000).default(''),
    lipSyncStrength: z.number().min(0).max(1).default(0.9),
  });

  const DreaminaProjectBodySchema = z.object({
    title: z.string().trim().min(1).max(120).default('Nový Dreamina projekt'),
    aspectRatio: z.enum(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']).default('9:16'),
    exportPreset: z
      .enum(['tiktok_916', 'reels_916', 'shorts_916', 'youtube_169', 'square_11'])
      .default('tiktok_916'),
    fps: z.number().int().min(24).max(60).default(30),
    durationSec: z.number().min(1).max(600).default(12),
    bpm: z.number().int().min(60).max(200).default(120),
    clips: z.array(DreaminaClipSchema).max(40).default([]),
    audioTracks: z.array(DreaminaAudioSchema).max(16).default([]),
    captions: z.array(DreaminaCaptionSchema).max(80).default([]),
    motionStrokes: z.array(DreaminaMotionStrokeSchema).max(60).default([]),
    avatarConfig: DreaminaAvatarSchema.default(DEFAULT_AVATAR_CONFIG),
    thumbnailUrl: z.string().max(2000).nullable().optional(),
  });

  app.get('/api/dreamina/templates', async (_req, res) => {
    const templates = await listDreaminaTemplates();
    return res.json({ templates });
  });

  app.post('/api/dreamina/templates/:id/remix', async (req, res) => {
    const id = String(req.params['id'] || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return res.json({ remixCount: null });
    }
    const remixCount = await incrementDreaminaTemplateRemix(id);
    return res.json({ remixCount });
  });

  app.get('/api/dreamina/projects', requireAuth, async (req: AuthRequest, res) => {
    try {
      const email = req.user!.email || `${req.user!.uid}@omniframe.local`;
      const user = await getOrCreateUser(req.user!.uid, email);
      const projects = await listDreaminaProjectsForUser(user.id);
      return res.json({ projects });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Načtení projektů selhalo.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/dreamina/projects', requireAuth, async (req: AuthRequest, res) => {
    const parsed = DreaminaProjectBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Neplatná data projektu časové osy.' });
    }
    try {
      const email = req.user!.email || `${req.user!.uid}@omniframe.local`;
      const user = await getOrCreateUser(req.user!.uid, email);
      const project = await createDreaminaProjectRecord(user.id, parsed.data);
      return res.status(201).json({ project });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Uložení projektu selhalo.';
      return res.status(500).json({ error: message });
    }
  });

  app.patch('/api/dreamina/projects/:id', requireAuth, async (req: AuthRequest, res) => {
    const id = String(req.params['id'] || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return res.status(400).json({ error: 'Neplatné ID projektu.' });
    }
    const parsed = DreaminaProjectBodySchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Neplatné změny projektu.' });
    }
    try {
      const email = req.user!.email || `${req.user!.uid}@omniframe.local`;
      const user = await getOrCreateUser(req.user!.uid, email);
      const updated = await updateDreaminaProjectRecord(user.id, id, parsed.data);
      if (!updated) {
        return res.status(404).json({ error: 'Projekt nebyl nalezen.' });
      }
      return res.json({ project: updated });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Aktualizace projektu selhala.';
      return res.status(500).json({ error: message });
    }
  });

  app.delete('/api/dreamina/projects/:id', requireAuth, async (req: AuthRequest, res) => {
    const id = String(req.params['id'] || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return res.status(400).json({ error: 'Neplatné ID projektu.' });
    }
    try {
      const email = req.user!.email || `${req.user!.uid}@omniframe.local`;
      const user = await getOrCreateUser(req.user!.uid, email);
      const deleted = await deleteDreaminaProjectRecord(user.id, id);
      if (!deleted) {
        return res.status(404).json({ error: 'Projekt nebyl nalezen.' });
      }
      return res.json({ deleted: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Smazání projektu selhalo.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/dreamina/text-to-template', optionalAuth, async (req, res) => {
    const Schema = z.object({
      prompt: z.string().trim().min(3).max(1200),
      exportPreset: z
        .enum(['tiktok_916', 'reels_916', 'shorts_916', 'youtube_169', 'square_11'])
        .default('tiktok_916'),
      sceneCount: z.number().int().min(2).max(6).default(3),
      bpm: z.number().int().min(60).max(200).default(120),
    });
    const parsed = Schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Zadejte popis videa (alespoň 3 znaky).' });
    }

    const { prompt, exportPreset, sceneCount, bpm } = parsed.data;
    const mediaPool = [
      SHOWCASE_MEDIA.coastal,
      SHOWCASE_MEDIA.kyoto,
      SHOWCASE_MEDIA.alpine,
      SHOWCASE_MEDIA.watch,
      SHOWCASE_MEDIA.portrait,
      SHOWCASE_MEDIA.atrium,
    ];
    const transitions = ['flash', 'zoom', 'slide', 'fade'] as const;
    const filters = ['cinematic', 'vibrant', 'warm', 'vintage'] as const;
    const beatLen = 60 / bpm;
    const sceneDur = Number((beatLen * 8).toFixed(2));
    const aspectRatio =
      exportPreset === 'youtube_169' ? '16:9' : exportPreset === 'square_11' ? '1:1' : '9:16';

    const clips = Array.from({ length: sceneCount }, (_, i) => ({
      id: `tt-clip-${Date.now()}-${i}`,
      label: `Scéna ${i + 1}: ${prompt.slice(0, 22)}${prompt.length > 22 ? '…' : ''}`,
      mediaUrl: mediaPool[(i + prompt.length) % mediaPool.length],
      startSec: Number((i * sceneDur).toFixed(2)),
      durationSec: sceneDur,
      speed: i % 2 === 1 ? 1.15 : 1,
      volume: 0.85,
      filter: filters[i % filters.length],
      transition: transitions[i % transitions.length],
      modelId: 'own-seedance-2.5-pro',
      prompt: `${prompt} — záběr ${i + 1}/${sceneCount}, filmový pohyb OWN-Seedance 2.5 PRO`,
      seed: 100000 + ((prompt.length * 997 + i * 131) % 899999),
      beatLocked: true,
    }));

    const totalDurationSec = Number((sceneCount * sceneDur).toFixed(2));
    const captions = buildAutoCaptionsFromScript(prompt, totalDurationSec, 'bold_pop');
    const audioTracks = [
      {
        id: `tt-audio-${Date.now()}`,
        label: `Chytrý Beat Track (${bpm} BPM)`,
        kind: 'music' as const,
        startSec: 0,
        durationSec: totalDurationSec,
        volume: 0.8,
        bpm,
        muted: false,
      },
    ];

    return res.json({
      template: {
        title: `AI Šablona · ${prompt.slice(0, 32)}`,
        aspectRatio,
        exportPreset,
        bpm,
        fps: exportPreset === 'shorts_916' ? 60 : exportPreset === 'youtube_169' ? 24 : 30,
        durationSec: totalDurationSec,
        clips,
        audioTracks,
        captions,
      },
    });
  });

  app.post('/api/dreamina/auto-captions', optionalAuth, async (req, res) => {
    const Schema = z.object({
      script: z.string().trim().min(2).max(2000),
      durationSec: z.number().min(1).max(600).default(12),
      style: z.enum(['bold_pop', 'minimal', 'neon_glow', 'karaoke']).default('karaoke'),
    });
    const parsed = Schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Zadejte text scénáře pro titulky.' });
    }
    const captions = buildAutoCaptionsFromScript(
      parsed.data.script,
      parsed.data.durationSec,
      parsed.data.style
    );
    return res.json({ captions });
  });

  app.post('/api/dreamina/beat-sync', optionalAuth, async (req, res) => {
    const Schema = z.object({
      clips: z.array(DreaminaClipSchema).min(1).max(40),
      bpm: z.number().int().min(60).max(200).default(120),
      beatsPerClip: z.number().int().min(2).max(32).default(8),
    });
    const parsed = Schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Neplatné klipy nebo BPM pro beat-sync.' });
    }
    const aligned = alignClipsToBeatGrid(
      parsed.data.clips,
      parsed.data.bpm,
      parsed.data.beatsPerClip
    );
    return res.json(aligned);
  });

  // --- Bezplatné AI Nástroje, OSINT (SSRF-safe) & HuggingFace Open-Weight API ---
  const handleDns = async (req: express.Request, res: express.Response) => {
    const domain = String(req.query['domain'] || '').trim();
    if (!domain) return res.status(400).json({ error: 'Zadejte parametr domain.' });
    try {
      return res.json(await runDnsOsint(domain));
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'DNS analýza selhala.' });
    }
  };
  app.get('/api/osint/dns', optionalAuth, handleDns);
  app.get('/v1/osint/dns', optionalAuth, handleDns);

  const handleTls = async (req: express.Request, res: express.Response) => {
    const domain = String(req.query['domain'] || '').trim();
    if (!domain) return res.status(400).json({ error: 'Zadejte parametr domain.' });
    try {
      return res.json(await runTlsOsint(domain));
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'TLS kontrola selhala.' });
    }
  };
  app.get('/api/osint/tls', optionalAuth, handleTls);
  app.get('/v1/osint/tls', optionalAuth, handleTls);

  const handleHeaders = async (req: express.Request, res: express.Response) => {
    const domain = String(req.query['domain'] || '').trim();
    if (!domain) return res.status(400).json({ error: 'Zadejte parametr domain.' });
    try {
      return res.json(await runHttpHeadersOsint(domain));
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Kontrola HTTP hlaviček selhala.' });
    }
  };
  app.get('/api/osint/headers', optionalAuth, handleHeaders);
  app.get('/v1/osint/headers', optionalAuth, handleHeaders);

  const handleRdap = async (req: express.Request, res: express.Response) => {
    const domain = String(req.query['domain'] || '').trim();
    if (!domain) return res.status(400).json({ error: 'Zadejte parametr domain.' });
    try {
      return res.json(await runRdapWhoisOsint(domain));
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'RDAP dotaz selhal.' });
    }
  };
  app.get('/api/osint/rdap', optionalAuth, handleRdap);
  app.get('/v1/osint/rdap', optionalAuth, handleRdap);

  const handleHfSearch = async (req: express.Request, res: express.Response) => {
    const q = String(req.query['q'] || '').trim();
    const task = String(req.query['task'] || 'all').trim();
    const limit = Math.max(1, Math.min(24, Number(req.query['limit'] || 12) || 12));
    try {
      const models = await searchHuggingFaceModels({ query: q, task, limit });
      return res.json({ models, source: 'HuggingFace Public API (zdarma)' });
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : 'HuggingFace API nedostupné.' });
    }
  };
  app.get('/api/osint/hf-models', optionalAuth, handleHfSearch);
  app.get('/v1/osint/hf-models', optionalAuth, handleHfSearch);

  const handleRecommend = (req: express.Request, res: express.Response) => {
    const q = String(req.query['q'] || '').slice(0, 300);
    return res.json(recommendFreeTools(q));
  };
  app.get('/api/tools/recommend', handleRecommend);
  app.get('/v1/tools/recommend', handleRecommend);

  const CustomToolBodySchema = z.object({
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(400).optional().default(''),
    category: z.string().trim().min(2).max(40).default('open_weight'),
    origin: z.enum(['open_weight', 'osint', 'self_hosted', 'browser', 'custom']).default('custom'),
    license: z.string().trim().max(60).optional().default('Vlastní / Zdarma'),
    endpointUrl: z
      .string()
      .trim()
      .max(500)
      .optional()
      .nullable()
      .refine((v) => !v || /^https?:\/\//i.test(v), 'URL musí začínat http:// nebo https://'),
    modelRepo: z.string().trim().max(180).optional().nullable(),
    tags: z.array(z.string().trim().max(32)).max(8).optional().default([]),
    runMode: z
      .enum(['local_ollama', 'local_comfyui', 'server_osint', 'browser', 'custom_api'])
      .default('custom_api'),
  });

  const handleListCustomTools = async (req: AuthRequest, res: express.Response) => {
    try {
      const email = req.user!.email || `${req.user!.uid}@omniframe.local`;
      const user = await getOrCreateUser(req.user!.uid, email);
      const tools = await listCustomAiToolsForUser(user.id);
      return res.json({ tools });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Načtení nástrojů selhalo.' });
    }
  };
  app.get('/api/tools/custom', requireAuth, handleListCustomTools);
  app.get('/v1/tools/custom', requireHybridAuth, handleListCustomTools);

  const handleCreateCustomTool = async (req: AuthRequest, res: express.Response) => {
    const parsed = CustomToolBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Neplatná data nástroje.' });
    }
    try {
      const email = req.user!.email || `${req.user!.uid}@omniframe.local`;
      const user = await getOrCreateUser(req.user!.uid, email);
      const tool = await createCustomAiToolRecord(user.id, parsed.data);
      return res.status(201).json({ tool });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Uložení nástroje selhalo.' });
    }
  };
  app.post('/api/tools/custom', requireAuth, handleCreateCustomTool);
  app.post('/v1/tools/custom', requireHybridAuth, handleCreateCustomTool);

  app.delete('/api/tools/custom/:id', requireAuth, async (req: AuthRequest, res) => {
    const id = String(req.params['id'] || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return res.status(400).json({ error: 'Neplatné ID nástroje.' });
    }
    try {
      const email = req.user!.email || `${req.user!.uid}@omniframe.local`;
      const user = await getOrCreateUser(req.user!.uid, email);
      const deleted = await deleteCustomAiToolRecord(user.id, id);
      if (!deleted) return res.status(404).json({ error: 'Nástroj nebyl nalezen.' });
      return res.json({ deleted: true });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Smazání nástroje selhalo.' });
    }
  });

  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  const port = Number(process.env['PORT'] ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`[omniframe] Hybrid Super-Studio listening on http://0.0.0.0:${port}`);
  });
}

void startServer();

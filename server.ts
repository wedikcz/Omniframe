import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import {
  AspectRatioSchema,
  AssetCategorySchema,
  DirectorStoryboardSchema,
  synthesizeStoryboardFallback,
  type DirectorStoryboard,
  type ProductionAsset,
} from './src/lib/studioLogic';
import {
  buildGradioQueueUrls,
  extractGradioVideoUrl,
  isPrivateOrReservedIp,
  normalizeGradioSpaceOrigin,
  parseGradioSseOutput,
  validateColabTunnelUrl,
} from './src/lib/engineAdapters';
import {
  OMNI_EXPERT_SPECS,
  OMNI_MODEL_ARCHITECTURE_SPEC,
  computeRouterWeights,
  parseSafeTensorsHeader,
  runRealTiesMergeModelExport,
} from './src/lib/omniModelLogic';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ProductionAssetInputSchema = z.object({
  id: z.string(),
  tag: z.string().min(2).max(40),
  name: z.string().min(1).max(80),
  category: AssetCategorySchema,
  descriptor: z.string().min(2).max(400),
  imageDataUrl: z.string().max(500_000),
});

const CreateDirectorBodySchema = z.object({
  prompt: z.string().trim().min(4, 'Prompt must be at least 4 characters').max(4000),
  aspectRatio: AspectRatioSchema.default('16:9'),
  targetFps: z.union([z.literal(24), z.literal(30)]).default(24),
  productionAssets: z.array(ProductionAssetInputSchema).max(20).default([]),
});

const EngineTestBodySchema = z.object({
  mode: z.enum(['hf_gradio_space', 'colab_tunnel']),
  url: z.string().trim().min(3).max(512),
  apiName: z.string().trim().max(120).optional().default('/predict'),
});

const EngineGenerateBodySchema = z.object({
  mode: z.enum(['hf_gradio_space', 'colab_tunnel']),
  url: z.string().trim().min(3).max(512),
  apiName: z.string().trim().max(120).optional().default('/predict'),
  projectId: z.string().min(1).max(80),
  sceneId: z.string().min(1).max(80),
  payload: z.object({
    model_id: z.enum(['wan-2.2-14b', 'ltx-2.5', 'minimax-h3']),
    prompt: z.string().min(1).max(4000),
    negative_prompt: z.string().max(1000).default('blurry, watermark'),
    init_image: z.string().nullable().default(null),
    reference_images: z.array(z.any()).max(12).default([]),
    camera_rig: z.record(z.string(), z.any()),
    audio_config: z.record(z.string(), z.any()),
    mastering: z.record(z.string(), z.any()),
    quality_guard: z.boolean().default(true),
    seed: z.number().int(),
    duration_sec: z.number().min(1).max(15),
    aspect_ratio: AspectRatioSchema,
  }),
});

const ModelRouteBodySchema = z.object({
  prompt: z.string().trim().min(2).max(4000),
  timestep: z.number().min(0).max(1000).default(500),
  colabTunnelUrl: z.string().trim().max(512).optional().default(''),
});

const ModelExportBodySchema = z.object({
  alphas: z.tuple([
    z.number().min(0).max(2),
    z.number().min(0).max(2),
    z.number().min(0).max(2),
    z.number().min(0).max(2),
  ]).default([0.4, 0.3, 0.2, 0.1]),
  density: z.number().min(0.05).max(1.0).default(0.7),
  colabTunnelUrl: z.string().trim().max(512).optional().default(''),
});

async function assertSafePublicHostname(targetUrl: string): Promise<URL> {
  const parsed = new URL(targetUrl);
  const records = await dns.lookup(parsed.hostname, { all: true });
  if (!records.length) {
    throw new Error(`DNS lookup returned no addresses for ${parsed.hostname}`);
  }
  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('Blocked connection to private or reserved IP address.');
    }
  }
  return parsed;
}

function buildDirectorSystemPrompt(assets: ProductionAsset[]): string {
  const assetRoster =
    assets.length > 0
      ? `\nProduction Bible Assets (PRESERVE exact @tags in visualPrompt whenever relevant):\n${assets
          .map((a) => `- ${a.tag} (${a.category}: ${a.name}): ${a.descriptor}`)
          .join('\n')}`
      : '';

  return `You are OmniFrame AI's Principal Film Director & Native OmniEngine Multi-Model Router.
Decompose the user's video brief into 3 to 5 cohesive cinematic scenes and route each scene to the best open-source Diffusers pipeline on OmniEngine:
- "wan-2.2-14b": Photorealistic environments, complex fluid/cloth/light physics, cinematic B-roll.
- "ltx-2.5": Any scene needing synchronized voiceover, dialogue, lip-sync, or foley SFX.
- "minimax-h3": High-velocity camera choreography, FPV drone tracking, orbital shots, dynamic action.
${assetRoster}

Return ONLY valid JSON matching this exact shape (no markdown, no explanation):
{
  "projectTitle": "string",
  "directorSummary": "string",
  "aspectRatio": "16:9" | "9:16" | "1:1",
  "targetFps": 24 | 30,
  "scenes": [
    {
      "sceneIndex": 0,
      "title": "string",
      "visualPrompt": "detailed visual prompt referencing @tags when applicable",
      "negativePrompt": "blurry, watermark, distortion",
      "audioPrompt": "sound design cue or null",
      "dialogueText": "spoken line or null",
      "sfxCue": "foley/SFX cue or null",
      "shotType": "Wide" | "Medium" | "Close-up" | "FPV",
      "cameraMovement": "Dolly In" | "Dolly Out" | "Orbit" | "Crane" | "Handheld" | "Pan",
      "filmLut": "Anamorphic 35mm" | "Kodak 2383" | "Cyberpunk Neon",
      "lightingNotes": "lighting description or null",
      "modelId": "wan-2.2-14b" | "ltx-2.5" | "minimax-h3",
      "routingReason": "why this OmniEngine pipeline fits the scene",
      "durationSec": 4,
      "chainToNext": true
    }
  ]
}`;
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('Response does not contain a JSON object');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

async function generateViaOpenSourceFreeApi(params: {
  prompt: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  targetFps: 24 | 30;
  assets: ProductionAsset[];
}): Promise<{ storyboard: DirectorStoryboard; providerLabel: string }> {
  const endpoint =
    process.env.OPEN_SOURCE_LLM_URL?.trim() || 'https://text.pollinations.ai/openai';
  const model = process.env.OPEN_SOURCE_LLM_MODEL?.trim() || 'openai';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (process.env.OPEN_SOURCE_LLM_API_KEY) {
      headers.Authorization = `Bearer ${process.env.OPEN_SOURCE_LLM_API_KEY}`;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.4,
        messages: [
          { role: 'system', content: buildDirectorSystemPrompt(params.assets) },
          {
            role: 'user',
            content: `Target aspectRatio: ${params.aspectRatio}, targetFps: ${params.targetFps}.\nBrief: ${params.prompt}`,
          },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`Open-source API HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('Open-source API returned empty content');
    }

    const parsedJson = extractJsonObject(content);
    const validated = DirectorStoryboardSchema.parse(parsedJson);
    return {
      storyboard: {
        ...validated,
        aspectRatio: params.aspectRatio,
        targetFps: params.targetFps,
      },
      providerLabel: process.env.OPEN_SOURCE_LLM_URL
        ? `Open-Source LLM (${model})`
        : 'Pollinations Free AI',
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function generateViaGeminiServer(params: {
  prompt: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  targetFps: 24 | 30;
  assets: ProductionAsset[];
}): Promise<{ storyboard: DirectorStoryboard; providerLabel: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY not configured');
  }

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `Aspect ratio: ${params.aspectRatio}, FPS: ${params.targetFps}.\nBrief: ${params.prompt}`,
          },
        ],
      },
    ],
    config: {
      systemInstruction: buildDirectorSystemPrompt(params.assets),
      temperature: 0.4,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          projectTitle: { type: Type.STRING },
          directorSummary: { type: Type.STRING },
          aspectRatio: { type: Type.STRING, enum: ['16:9', '9:16', '1:1'] },
          targetFps: { type: Type.INTEGER, enum: [24, 30] },
          scenes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sceneIndex: { type: Type.INTEGER },
                title: { type: Type.STRING },
                visualPrompt: { type: Type.STRING },
                negativePrompt: { type: Type.STRING },
                audioPrompt: { type: Type.STRING, nullable: true },
                dialogueText: { type: Type.STRING, nullable: true },
                sfxCue: { type: Type.STRING, nullable: true },
                shotType: {
                  type: Type.STRING,
                  enum: ['Wide', 'Medium', 'Close-up', 'FPV'],
                },
                cameraMovement: {
                  type: Type.STRING,
                  enum: ['Dolly In', 'Dolly Out', 'Orbit', 'Crane', 'Handheld', 'Pan'],
                },
                filmLut: {
                  type: Type.STRING,
                  enum: ['Anamorphic 35mm', 'Kodak 2383', 'Cyberpunk Neon'],
                },
                lightingNotes: { type: Type.STRING, nullable: true },
                modelId: {
                  type: Type.STRING,
                  enum: ['wan-2.2-14b', 'ltx-2.5', 'minimax-h3'],
                },
                routingReason: { type: Type.STRING },
                durationSec: { type: Type.NUMBER },
                chainToNext: { type: Type.BOOLEAN },
              },
              required: [
                'sceneIndex',
                'title',
                'visualPrompt',
                'negativePrompt',
                'shotType',
                'cameraMovement',
                'filmLut',
                'modelId',
                'routingReason',
                'durationSec',
              ],
            },
          },
        },
        required: [
          'projectTitle',
          'directorSummary',
          'aspectRatio',
          'targetFps',
          'scenes',
        ],
      },
    },
  });

  if (!response.text) {
    throw new Error('Gemini returned empty text');
  }
  const validated = DirectorStoryboardSchema.parse(JSON.parse(response.text));
  return {
    storyboard: {
      ...validated,
      aspectRatio: params.aspectRatio,
      targetFps: params.targetFps,
    },
    providerLabel: 'Gemini Structured Director',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'omniframe-studio', engine: 'omniengine' });
  });

  app.post('/api/director', async (req, res) => {
    const parsed = CreateDirectorBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Invalid director brief',
        details: parsed.error.flatten(),
      });
    }

    const { prompt, aspectRatio, targetFps, productionAssets } = parsed.data;

    try {
      const result = await generateViaOpenSourceFreeApi({
        prompt,
        aspectRatio,
        targetFps,
        assets: productionAssets,
      });
      return res.json(result);
    } catch (openSourceErr) {
      console.warn(
        '[director] Open-source free API unavailable, attempting secondary provider:',
        openSourceErr instanceof Error ? openSourceErr.message : openSourceErr
      );
      try {
        const geminiResult = await generateViaGeminiServer({
          prompt,
          aspectRatio,
          targetFps,
          assets: productionAssets,
        });
        return res.json(geminiResult);
      } catch {
        const storyboard = synthesizeStoryboardFallback(
          prompt,
          aspectRatio,
          targetFps,
          productionAssets
        );
        return res.json({
          storyboard,
          providerLabel: 'Local Director Synthesizer',
        });
      }
    }
  });

  app.get('/api/engine/status', (_req, res) => {
    const hasServerHfToken = Boolean(
      process.env.HF_TOKEN && process.env.HF_TOKEN.trim().length > 0
    );
    res.json({
      hasServerHfToken,
      supportedModes: ['local_sim', 'hf_gradio_space', 'colab_tunnel'],
    });
  });

  app.get('/api/engine/colab-file', (req, res) => {
    const fileParam = String(req.query.file ?? 'notebook');
    const fileMap: Record<string, { relPath: string; downloadName: string; mime: string }> = {
      notebook: {
        relPath: 'colab_worker.ipynb',
        downloadName: 'colab_worker.ipynb',
        mime: 'application/x-ipynb+json',
      },
      script: {
        relPath: path.join('engine', 'launch_colab.py'),
        downloadName: 'launch_colab.py',
        mime: 'text/x-python',
      },
      omnivideogen: {
        relPath: path.join('engine', 'omni_video_gen.py'),
        downloadName: 'omni_video_gen.py',
        mime: 'text/x-python',
      },
    };
    const selected = fileMap[fileParam];
    if (!selected) {
      return res.status(400).json({ error: 'Invalid file parameter' });
    }
    const resolved = path.resolve(__dirname, selected.relPath);
    if (!resolved.startsWith(__dirname + path.sep) || !fs.existsSync(resolved)) {
      return res.status(404).json({ error: 'Colab launcher file not found' });
    }
    res.setHeader('Content-Type', selected.mime);
    res.setHeader('Content-Disposition', `attachment; filename="${selected.downloadName}"`);
    return res.sendFile(resolved);
  });

  app.post('/api/engine/test', async (req, res) => {
    const parsed = EngineTestBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: 'Invalid Engine Settings payload',
        details: parsed.error.flatten(),
      });
    }

    const { mode, url } = parsed.data;
    const hasServerHfToken = Boolean(process.env.HF_TOKEN?.trim());
    const startedAt = Date.now();

    try {
      if (mode === 'hf_gradio_space') {
        const spaceOrigin = normalizeGradioSpaceOrigin(url);
        await assertSafePublicHostname(spaceOrigin);

        const { infoUrls } = buildGradioQueueUrls(spaceOrigin, parsed.data.apiName);
        const headers: Record<string, string> = {};
        if (hasServerHfToken) {
          headers.Authorization = `Bearer ${process.env.HF_TOKEN!.trim()}`;
        }

        let lastStatus = 0;
        let ok = false;
        let infoDetail = '';

        for (const infoUrl of infoUrls) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 8000);
          try {
            const resp = await fetch(infoUrl, {
              headers,
              redirect: 'manual',
              signal: controller.signal,
            });
            lastStatus = resp.status;
            if (resp.ok) {
              ok = true;
              const body = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
              const namedCount =
                body.named_endpoints && typeof body.named_endpoints === 'object'
                  ? Object.keys(body.named_endpoints).length
                  : 0;
              infoDetail = namedCount
                ? `${namedCount} Gradio endpoints detected`
                : 'Gradio Space queue reachable';
              break;
            }
          } finally {
            clearTimeout(timer);
          }
        }

        const latencyMs = Date.now() - startedAt;
        if (!ok) {
          return res.status(502).json({
            ok: false,
            mode,
            targetUrl: spaceOrigin,
            latencyMs,
            engine: 'Hugging Face Gradio Space',
            cudaAvailable: false,
            gpuName: null,
            hasServerHfToken,
            message: `Space responded with HTTP ${lastStatus || 'timeout'}. Check URL or sleep state.`,
          });
        }

        return res.json({
          ok: true,
          mode,
          targetUrl: spaceOrigin,
          latencyMs,
          engine: 'Hugging Face Gradio Space',
          cudaAvailable: true,
          gpuName: 'ZeroGPU / HF Space',
          hasServerHfToken,
          message: `${infoDetail}${hasServerHfToken ? ' (HF_TOKEN active)' : ' (Anonymous quota)'}.`,
        });
      }

      // Colab / Tunnel Ping
      const tunnelOrigin = validateColabTunnelUrl(url);
      await assertSafePublicHostname(tunnelOrigin);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const resp = await fetch(`${tunnelOrigin}/health`, {
          redirect: 'manual',
          signal: controller.signal,
        });
        const latencyMs = Date.now() - startedAt;
        if (!resp.ok) {
          return res.status(502).json({
            ok: false,
            mode,
            targetUrl: tunnelOrigin,
            latencyMs,
            engine: 'Colab OmniEngine Worker',
            cudaAvailable: false,
            gpuName: null,
            hasServerHfToken,
            message: `Colab tunnel /health returned HTTP ${resp.status}.`,
          });
        }

        const health = (await resp.json()) as {
          status?: string;
          engine?: string;
          cuda_available?: boolean;
          gpu_name?: string | null;
        };

        return res.json({
          ok: health.status === 'ok',
          mode,
          targetUrl: tunnelOrigin,
          latencyMs,
          engine: health.engine || 'omniengine-colab',
          cudaAvailable: Boolean(health.cuda_available),
          gpuName: health.gpu_name ?? (health.cuda_available ? 'CUDA GPU' : 'CPU Mode'),
          hasServerHfToken,
          message: `Connected in ${latencyMs}ms · ${
            health.gpu_name || (health.cuda_available ? 'CUDA GPU ready' : 'CPU fallback')
          }.`,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      return res.status(400).json({
        ok: false,
        mode,
        targetUrl: url,
        latencyMs: Date.now() - startedAt,
        engine: mode === 'hf_gradio_space' ? 'Hugging Face Gradio Space' : 'Colab Tunnel',
        cudaAvailable: false,
        gpuName: null,
        hasServerHfToken,
        message: err instanceof Error ? err.message : 'Connection validation failed.',
      });
    }
  });

  app.post('/api/engine/generate', async (req, res) => {
    const parsed = EngineGenerateBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: 'Invalid remote generation payload',
        details: parsed.error.flatten(),
      });
    }

    const { mode, url, apiName, projectId, sceneId, payload } = parsed.data;
    const jobId = `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

    try {
      if (mode === 'hf_gradio_space') {
        const spaceOrigin = normalizeGradioSpaceOrigin(url);
        await assertSafePublicHostname(spaceOrigin);
        const { primaryCallUrl, legacyCallUrl } = buildGradioQueueUrls(spaceOrigin, apiName);
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (process.env.HF_TOKEN?.trim()) {
          headers.Authorization = `Bearer ${process.env.HF_TOKEN.trim()}`;
        }

        const callBody = JSON.stringify({
          data: [payload.prompt, payload.negative_prompt, payload.duration_sec, payload.seed],
        });

        let activeCallBase = primaryCallUrl;
        let submitResp = await fetch(primaryCallUrl, {
          method: 'POST',
          headers,
          body: callBody,
          redirect: 'manual',
        });

        if (submitResp.status === 404) {
          activeCallBase = legacyCallUrl;
          submitResp = await fetch(legacyCallUrl, {
            method: 'POST',
            headers,
            body: callBody,
            redirect: 'manual',
          });
        }

        if (!submitResp.ok) {
          throw new Error(`Gradio queue rejected job (HTTP ${submitResp.status})`);
        }

        const submitJson = (await submitResp.json()) as { event_id?: string };
        if (!submitJson.event_id) {
          throw new Error('Gradio Space did not return an event_id');
        }

        const streamResp = await fetch(
          `${activeCallBase}/${encodeURIComponent(submitJson.event_id)}`,
          {
            headers,
            redirect: 'manual',
          }
        );
        if (!streamResp.ok) {
          throw new Error(`Gradio result stream failed (HTTP ${streamResp.status})`);
        }
        const sseText = await streamResp.text();
        const parsedSse = parseGradioSseOutput(sseText);
        if (parsedSse.status === 'error') {
          throw new Error(parsedSse.errorMessage || 'Gradio execution failed');
        }

        return res.json({
          ok: true,
          jobId,
          provider: 'hf_gradio_space',
          outputUrl: extractGradioVideoUrl(parsedSse.data),
          output: parsedSse.data,
        });
      }

      // Google Colab Tunnel Mode
      const tunnelOrigin = validateColabTunnelUrl(url);
      await assertSafePublicHostname(tunnelOrigin);

      const submitResp = await fetch(`${tunnelOrigin}/v1/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        redirect: 'manual',
        body: JSON.stringify({
          job_id: jobId,
          project_id: projectId,
          scene_id: sceneId,
          ...payload,
        }),
      });

      if (!submitResp.ok) {
        throw new Error(`Colab worker rejected job (HTTP ${submitResp.status})`);
      }

      // Poll Colab worker status up to ~90s
      for (let i = 0; i < 45; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const pollResp = await fetch(`${tunnelOrigin}/v1/jobs/${encodeURIComponent(jobId)}`, {
          redirect: 'manual',
        });
        if (!pollResp.ok) continue;
        const jobState = (await pollResp.json()) as {
          status?: string;
          outputUrl?: string;
          lastFrameDataUrl?: string;
          errorMessage?: string;
        };
        if (jobState.status === 'COMPLETED') {
          return res.json({
            ok: true,
            jobId,
            provider: 'colab_tunnel',
            outputUrl: jobState.outputUrl ? `${tunnelOrigin}${jobState.outputUrl}` : null,
            lastFrameDataUrl: jobState.lastFrameDataUrl ?? null,
          });
        }
        if (jobState.status === 'FAILED') {
          throw new Error(jobState.errorMessage || 'Colab worker failed rendering scene');
        }
      }

      throw new Error('Colab worker timed out waiting for scene completion');
    } catch (err) {
      return res.status(502).json({
        ok: false,
        jobId,
        error: err instanceof Error ? err.message : 'Remote compute execution error',
      });
    }
  });

  app.get('/api/model/architecture', (_req, res) => {
    res.json({
      ...OMNI_MODEL_ARCHITECTURE_SPEC,
      experts: OMNI_EXPERT_SPECS,
    });
  });

  app.post('/api/model/route', async (req, res) => {
    const parsed = ModelRouteBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Invalid router probe request',
        details: parsed.error.flatten(),
      });
    }
    const { prompt, timestep, colabTunnelUrl } = parsed.data;

    if (colabTunnelUrl) {
      try {
        const tunnelOrigin = validateColabTunnelUrl(colabTunnelUrl);
        await assertSafePublicHostname(tunnelOrigin);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
          const remote = await fetch(`${tunnelOrigin}/v1/model/route`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            redirect: 'manual',
            signal: controller.signal,
            body: JSON.stringify({ prompt, timestep }),
          });
          if (remote.ok) {
            const json = (await remote.json()) as Record<string, unknown>;
            return res.json({ ...json, source: 'colab_worker' });
          }
        } finally {
          clearTimeout(timer);
        }
      } catch {
        // Fall through cleanly to local router computation
      }
    }

    const result = computeRouterWeights(prompt, timestep);
    return res.json({ ...result, source: 'local_neural_router' });
  });

  app.post('/api/model/export-safetensors', async (req, res) => {
    const parsed = ModelExportBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Invalid SafeTensors export parameters',
        details: parsed.error.flatten(),
      });
    }
    const { alphas, density, colabTunnelUrl } = parsed.data;

    if (colabTunnelUrl) {
      try {
        const tunnelOrigin = validateColabTunnelUrl(colabTunnelUrl);
        await assertSafePublicHostname(tunnelOrigin);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12_000);
        try {
          const remote = await fetch(`${tunnelOrigin}/v1/model/export-weights`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            redirect: 'manual',
            signal: controller.signal,
            body: JSON.stringify({ alphas, density, run_ties_merge: true }),
          });
          if (remote.ok) {
            const json = (await remote.json()) as Record<string, unknown>;
            const dlResp = await fetch(
              `${tunnelOrigin}/v1/model/weights/omnivideogen_v1_custom.safetensors`,
              { redirect: 'manual', signal: controller.signal }
            );
            if (dlResp.ok) {
              const buf = Buffer.from(await dlResp.arrayBuffer());
              const weightsDir = path.resolve(__dirname, 'weights');
              fs.mkdirSync(weightsDir, { recursive: true });
              const targetPath = path.resolve(weightsDir, 'omnivideogen_v1_custom.safetensors');
              if (targetPath.startsWith(weightsDir + path.sep)) {
                fs.writeFileSync(targetPath, buf);
              }
            }
            return res.json({
              ...json,
              source: 'colab_worker',
              downloadUrl: '/api/model/weights/omnivideogen_v1_custom.safetensors',
            });
          }
        } finally {
          clearTimeout(timer);
        }
      } catch {
        // Fall through to local SafeTensors serializer
      }
    }

    const built = runRealTiesMergeModelExport({ alphas, density });

    const weightsDir = path.resolve(__dirname, 'weights');
    fs.mkdirSync(weightsDir, { recursive: true });
    const targetPath = path.resolve(weightsDir, 'omnivideogen_v1_custom.safetensors');
    if (!targetPath.startsWith(weightsDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid checkpoint path' });
    }
    fs.writeFileSync(targetPath, built.bytes);
    const sha256 = crypto.createHash('sha256').update(built.bytes).digest('hex');

    return res.json({
      filename: 'omnivideogen_v1_custom.safetensors',
      tensorCount: built.tensorCount,
      totalParameters: built.totalParameters,
      sizeBytes: built.bytes.byteLength,
      sha256,
      source: 'local_safetensors_synth',
      downloadUrl: '/api/model/weights/omnivideogen_v1_custom.safetensors',
      tiesAudit: built.tiesAudit,
    });
  });

  app.get('/api/model/inspect-weights', (_req, res) => {
    const weightsDir = path.resolve(__dirname, 'weights');
    const targetPath = path.resolve(weightsDir, 'omnivideogen_v1_custom.safetensors');
    if (!targetPath.startsWith(weightsDir + path.sep) || !fs.existsSync(targetPath)) {
      return res.status(404).json({ error: 'SafeTensors checkpoint has not been exported yet' });
    }
    const bytes = new Uint8Array(fs.readFileSync(targetPath));
    const parsed = parseSafeTensorsHeader(bytes);
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    return res.json({
      filename: 'omnivideogen_v1_custom.safetensors',
      sizeBytes: bytes.byteLength,
      sha256,
      headerByteLength: parsed.headerByteLength,
      metadata: parsed.metadata,
      tensorCount: parsed.tensors.length,
      tensors: parsed.tensors,
    });
  });

  app.get('/api/model/weights/omnivideogen_v1_custom.safetensors', (_req, res) => {
    const weightsDir = path.resolve(__dirname, 'weights');
    const targetPath = path.resolve(weightsDir, 'omnivideogen_v1_custom.safetensors');
    if (!targetPath.startsWith(weightsDir + path.sep) || !fs.existsSync(targetPath)) {
      return res.status(404).json({ error: 'SafeTensors checkpoint has not been exported yet' });
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="omnivideogen_v1_custom.safetensors"');
    return res.sendFile(targetPath);
  });

  const isProd = process.env.NODE_ENV === 'production';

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

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`[omniframe] Server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();

import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { generateVideo, circuitStatus } from './src/server/omniAdapter';
import { isPrivateOrReservedIp } from './src/lib/engineAdapters';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const EngineMode = z.enum(['zerogpu', 'oci', 'webgpu']);
const EngineConfig = z.object({ mode: EngineMode, hfSpaceUrl: z.string().max(512).optional(), hfToken: z.string().max(4096).optional(), ociWorkerUrl: z.string().max(512).optional() }).strict();
const Generation = z.object({ prompt: z.string().trim().min(1).max(4000), durationSec: z.number().min(1).max(15).default(5), width: z.number().int().min(320).max(1280).default(768), height: z.number().int().min(240).max(720).default(432), fps: z.number().int().min(12).max(30).default(24), agent: z.enum(['video', 'visual']).default('video'), negativePrompt: z.string().max(1000).optional(), seed: z.number().int().optional(), mode: EngineMode.optional() }).strict();
let activeEngine = process.env.DEFAULT_ENGINE_MODE === 'oci' ? 'oci' : process.env.DEFAULT_ENGINE_MODE === 'webgpu' ? 'webgpu' : 'zerogpu';
const activity: Array<{ id: string; type: string; at: string; detail: Record<string, unknown> }> = [];
const openApi = {
  openapi: '3.1.0', info: { title: 'NEXUS X OS OmniFrame API', version: '1.0.0' },
  paths: {
    '/v1/system/engine': { post: { summary: 'Set active compute engine configuration', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', additionalProperties: false, required: ['mode'], properties: { mode: { type: 'string', enum: ['zerogpu', 'oci', 'webgpu'] }, hfSpaceUrl: { type: 'string', format: 'uri' }, hfToken: { type: 'string', writeOnly: true }, ociWorkerUrl: { type: 'string', format: 'uri' } } } } } }, responses: { '200': { description: 'Engine configuration updated' }, '400': { description: 'Invalid configuration' } } } },
    '/v1/system/engine/health': { get: { summary: 'Check configured engine health', responses: { '200': { description: 'Health and circuit-breaker status' } } } },
    '/v1/factory/generations': { post: { summary: 'Generate video via ZeroGPU, OCI, or local MoviePy fallback', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', additionalProperties: false, required: ['prompt'], properties: { prompt: { type: 'string', minLength: 1, maxLength: 4000 }, durationSec: { type: 'number', minimum: 1, maximum: 15, default: 5 }, width: { type: 'integer', minimum: 320, maximum: 1280 }, height: { type: 'integer', minimum: 240, maximum: 720 }, fps: { type: 'integer', minimum: 12, maximum: 30 }, agent: { type: 'string', enum: ['video', 'visual'] }, negativePrompt: { type: 'string' }, seed: { type: 'integer' }, mode: { type: 'string', enum: ['zerogpu', 'oci', 'webgpu'] } } } } } }, responses: { '200': { description: 'Generation result', content: { 'application/json': { schema: { type: 'object', required: ['jobId', 'provider', 'outputUrl', 'fallback'], properties: { jobId: { type: 'string' }, provider: { type: 'string' }, outputUrl: { type: 'string' }, localPath: { type: 'string' }, fallback: { type: 'boolean' }, r2Url: { type: 'string' }, warnings: { type: 'array', items: { type: 'string' } } } } } } }, '400': { description: 'Invalid generation request' }, '503': { description: 'All generation paths failed' } } } },
  },
};

async function safePublicUrl(value: string): Promise<URL> {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Endpoint must be public HTTPS without embedded credentials.');
  const addresses = await dns.lookup(url.hostname, { all: true });
  if (!addresses.length || addresses.some(({ address }) => isPrivateOrReservedIp(address))) throw new Error('Endpoint resolves to a private or reserved address.');
  return url;
}
function audit(type: string, detail: Record<string, unknown>): void {
  activity.unshift({ id: crypto.randomUUID(), type, at: new Date().toISOString(), detail });
  if (activity.length > 500) activity.length = 500;
}
async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));
  app.use('/renders', express.static(path.resolve(__dirname, 'public/renders'), { dotfiles: 'deny', index: false, fallthrough: false }));
  app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'nexus-omniframe', engine: activeEngine }));
  app.get('/openapi.json', (_req, res) => res.json(openApi));
  app.get('/docs', (_req, res) => res.type('html').send(`<!doctype html><html><head><title>NEXUS API Docs</title><meta charset="utf-8"><style>body{margin:2rem;background:#05080c;color:#d7faff;font:16px system-ui}a{color:#00f0ff}pre{white-space:pre-wrap;background:#101820;padding:1rem;border-radius:8px}</style></head><body><h1>NEXUS X OS API</h1><p>OpenAPI 3.1 specification: <a href="/openapi.json">/openapi.json</a></p><pre>${JSON.stringify(openApi, null, 2).replaceAll('<', '&lt;')}</pre></body></html>`));
  app.get('/v1/system/engine/health', async (_req, res) => {
    const started = Date.now();
    const checks: Record<string, unknown> = { local: { ok: true }, circuits: circuitStatus() };
    for (const [mode, raw] of [['zerogpu', process.env.HF_SPACE_URL], ['oci', process.env.OCI_WORKER_URL]] as const) {
      if (!raw) { checks[mode] = { configured: false, ok: false }; continue; }
      try {
        const endpoint = mode === 'zerogpu' ? new URL('/gradio_api/info', (await import('./src/lib/engineAdapters')).normalizeGradioSpaceOrigin(raw)).toString() : new URL('/health', await safePublicUrl(raw)).toString();
        const response = await fetch(endpoint, { signal: AbortSignal.timeout(7000), redirect: 'error', headers: mode === 'zerogpu' && process.env.HF_TOKEN ? { Authorization: `Bearer ${process.env.HF_TOKEN}` } : {} });
        checks[mode] = { configured: true, ok: response.ok, status: response.status, latencyMs: Date.now() - started };
      } catch (error) { checks[mode] = { configured: true, ok: false, error: error instanceof Error ? error.message : 'unreachable' }; }
    }
    res.json({ mode: activeEngine, checks, status: Object.values(checks).some((item) => typeof item === 'object' && item !== null && 'ok' in item && (item as {ok:boolean}).ok) ? 'ok' : 'degraded' });
  });
  app.post('/v1/system/engine', async (req, res) => {
    const parsed = EngineConfig.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid engine configuration', details: parsed.error.flatten() });
    const cfg = parsed.data;
    try {
      if (cfg.hfSpaceUrl) { await safePublicUrl((await import('./src/lib/engineAdapters')).normalizeGradioSpaceOrigin(cfg.hfSpaceUrl)); process.env.HF_SPACE_URL = cfg.hfSpaceUrl; }
      if (cfg.ociWorkerUrl) { await safePublicUrl(cfg.ociWorkerUrl); process.env.OCI_WORKER_URL = cfg.ociWorkerUrl; }
    } catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid endpoint' }); }
    if (cfg.hfToken) process.env.HF_TOKEN = cfg.hfToken;
    activeEngine = cfg.mode;
    process.env.DEFAULT_ENGINE_MODE = cfg.mode;
    audit('engine.updated', { mode: cfg.mode, hfSpaceConfigured: Boolean(process.env.HF_SPACE_URL), ociConfigured: Boolean(process.env.OCI_WORKER_URL) });
    return res.json({ ok: true, mode: activeEngine, configured: { hfSpace: Boolean(process.env.HF_SPACE_URL), oci: Boolean(process.env.OCI_WORKER_URL), hfToken: Boolean(process.env.HF_TOKEN) } });
  });
  app.post('/v1/factory/generations', async (req, res) => {
    const parsed = Generation.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid generation request', details: parsed.error.flatten() });
    const request = parsed.data;
    audit('generation.started', { agent: request.agent, mode: request.mode ?? activeEngine, promptLength: request.prompt.length });
    try {
      const result = await generateVideo({ ...request, mode: request.mode ?? activeEngine });
      audit('generation.completed', { jobId: result.jobId, provider: result.provider, fallback: result.fallback });
      return res.json(result);
    } catch (error) {
      audit('generation.failed', { message: error instanceof Error ? error.message : String(error) });
      return res.status(503).json({ error: 'Generation pipeline failed', message: error instanceof Error ? error.message : 'Unknown generation error' });
    }
  });
  app.get('/v1/activity', (_req, res) => res.json({ events: activity }));

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist'); app.use(express.static(distDir));
    app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
  }
  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => console.log(`[nexus] listening on ${port}`));
}
void startServer();

import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type EngineMode = 'zerogpu' | 'oci' | 'webgpu';
export interface GenerationRequest {
  prompt: string;
  durationSec?: number;
  width?: number;
  height?: number;
  fps?: number;
  agent?: 'video' | 'visual' | string;
  negativePrompt?: string;
  seed?: number;
  mode?: EngineMode;
}
export interface GenerationResult {
  jobId: string;
  provider: string;
  outputUrl: string;
  localPath: string;
  fallback: boolean;
  r2Url?: string;
  warnings: string[];
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rendersDir = path.resolve(__dirname, '../../public/renders');
const circuits = new Map<string, { failures: number; openUntil: number }>();
const CIRCUIT_FAILURE_LIMIT = 3;
const CIRCUIT_COOLDOWN_MS = 60_000;

function circuitAllows(key: string): boolean {
  return (circuits.get(key)?.openUntil ?? 0) <= Date.now();
}
function recordFailure(key: string): void {
  const state = circuits.get(key) ?? { failures: 0, openUntil: 0 };
  state.failures += 1;
  if (state.failures >= CIRCUIT_FAILURE_LIMIT) state.openUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
  circuits.set(key, state);
}
function recordSuccess(key: string): void { circuits.set(key, { failures: 0, openUntil: 0 }); }

function normalizeSpace(input: string): string {
  const value = input.trim();
  const slug = value.match(/^([\w.-]+)\/([\w.-]+)$/);
  if (slug) return `https://${slug[1]}-${slug[2]}.hf.space`;
  const parsed = new URL(value);
  if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.hf.space')) {
    throw new Error('HF Space must be a public HTTPS *.hf.space URL or owner/space slug.');
  }
  return parsed.origin;
}

async function validatePublicHttps(input: string): Promise<URL> {
  const url = new URL(input);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Worker URL must be HTTPS without embedded credentials.');
  const results = await dns.lookup(url.hostname, { all: true });
  if (!results.length || results.some((x) => /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address) || x.address === '::1' || x.address.startsWith('fc') || x.address.startsWith('fd') || x.address.startsWith('fe80:'))) {
    throw new Error('Blocked private or reserved worker address.');
  }
  return url;
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 95_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try { return await fetch(url, { ...init, signal: controller.signal, redirect: 'error' }); }
  finally { clearTimeout(timer); }
}

function findFile(value: unknown): string | null {
  if (typeof value === 'string') return /^https?:\/\//i.test(value) ? value : null;
  if (Array.isArray(value)) { for (const item of value) { const found = findFile(item); if (found) return found; } }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of ['url', 'video', 'path', 'name']) {
      const found = findFile(record[key]); if (found) return found;
    }
    for (const item of Object.values(record)) { const found = findFile(item); if (found) return found; }
  }
  return null;
}

async function fetchMedia(url: string, headers: HeadersInit = {}): Promise<Buffer> {
  const response = await fetchWithTimeout(url, { headers }, 60_000);
  if (!response.ok) throw new Error(`Video download failed (HTTP ${response.status}).`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 16 || bytes.length > 512 * 1024 * 1024) throw new Error('Video response has invalid or excessive size.');
  return bytes;
}

async function generateHf(request: GenerationRequest): Promise<Buffer> {
  const space = process.env.HF_SPACE_URL?.trim();
  if (!space) throw new Error('HF_SPACE_URL is not configured.');
  const spaceUrl = normalizeSpace(space);
  await validatePublicHttps(spaceUrl);
  // Lazy import keeps local-only installations usable without loading Gradio client code.
  const { Client } = await import('@gradio/client');
  const client = await Client.connect(spaceUrl, process.env.HF_TOKEN ? { hf_token: process.env.HF_TOKEN } : undefined);
  const result = await client.predict('/predict', {
    prompt: request.prompt,
    negative_prompt: request.negativePrompt ?? 'blurry, watermark, distorted',
    duration: request.durationSec ?? 5,
    seed: request.seed ?? -1,
  });
  const mediaUrl = findFile(result.data);
  if (!mediaUrl) throw new Error('Gradio returned no downloadable video output.');
  const checked = new URL(mediaUrl);
  if (checked.protocol !== 'https:') throw new Error('Gradio media URL must use HTTPS.');
  return fetchMedia(checked.toString(), process.env.HF_TOKEN ? { Authorization: `Bearer ${process.env.HF_TOKEN}` } : {});
}

async function generateOci(request: GenerationRequest, jobId: string): Promise<Buffer> {
  const raw = process.env.OCI_WORKER_URL?.trim();
  if (!raw) throw new Error('OCI_WORKER_URL is not configured.');
  const base = await validatePublicHttps(raw);
  const response = await fetchWithTimeout(new URL('/predict', base).toString(), {
    method: 'POST', headers: {
      'Content-Type': 'application/json',
      ...(process.env.OCI_API_KEY ? { Authorization: `Bearer ${process.env.OCI_API_KEY}` } : {}),
    }, body: JSON.stringify({ ...request, job_id: jobId }),
  }, 180_000);
  if (!response.ok) throw new Error(`OCI worker returned HTTP ${response.status}: ${(await response.text()).slice(0, 500)}`);
  const type = response.headers.get('content-type') ?? '';
  if (type.includes('video/')) return Buffer.from(await response.arrayBuffer());
  const data = await response.json() as { video_url?: string; output_url?: string; video?: string; status?: string };
  const output = data.video_url ?? data.output_url ?? data.video;
  if (!output) throw new Error('OCI worker response did not include a video URL or video bytes.');
  const outputUrl = new URL(output, base);
  if (outputUrl.origin !== base.origin) await validatePublicHttps(outputUrl.toString());
  return fetchMedia(outputUrl.toString(), process.env.OCI_API_KEY ? { Authorization: `Bearer ${process.env.OCI_API_KEY}` } : {});
}

async function renderKineticStoryboard(request: GenerationRequest, jobId: string): Promise<Buffer> {
  const script = `from moviepy import ColorClip, TextClip, CompositeVideoClip, concatenate_videoclips\nfrom PIL import Image, ImageDraw, ImageFont\nimport os, textwrap\n\nout=${JSON.stringify(path.join(rendersDir, `${jobId}.mp4`))}\nw=max(320,min(1280,int(${request.width ?? 768}))); h=max(240,min(720,int(${request.height ?? 432}))); fps=max(12,min(30,int(${request.fps ?? 24}))); dur=max(1,min(15,float(${request.durationSec ?? 5})))\n# Deterministic local kinetic storyboard: animated dark cards with readable prompt captions.\ntry: font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', max(18,w//28))\nexcept Exception: font=ImageFont.load_default()\nimg=Image.new('RGB',(w,h),(5,9,16)); draw=ImageDraw.Draw(img); draw.rectangle((0,0,w,8),fill=(0,240,255)); draw.text((w*0.06,h*0.18),'NEXUS X  /  LOCAL STORYBOARD',font=font,fill=(0,240,255))\nlines=textwrap.wrap(${JSON.stringify(request.prompt.slice(0, 700))},width=max(20,w//14))[:8]\ny=int(h*0.38)\nfor line in lines: draw.text((w*0.06,y),line,font=font,fill=(235,245,250)); y+=int(h*0.09)\nframe=ColorClip(size=(w,h),color=(5,9,16),duration=dur).with_fps(fps)\n# A generated caption card still produces a valid MP4 when optional ImageMagick is unavailable.\nfrom moviepy import ImageClip\nclip=ImageClip(img).with_duration(dur).with_fps(fps)\nclip.write_videofile(out,codec='libx264',audio=False,logger=None,preset='ultrafast')\n`;
  await fs.mkdir(rendersDir, { recursive: true });
  const { spawn } = await import('node:child_process');
  await new Promise<void>((resolve, reject) => {
    const child = spawn(process.env.PYTHON_BIN ?? 'python3', ['-c', script], { stdio: ['ignore', 'ignore', 'pipe'] });
    let error = ''; child.stderr.on('data', (chunk) => { error += chunk.toString(); });
    child.once('error', reject); child.once('close', (code) => code === 0 ? resolve() : reject(new Error(`MoviePy fallback failed (${code}): ${error.slice(-1200)}`)));
  });
  return fs.readFile(path.join(rendersDir, `${jobId}.mp4`));
}

async function postProcess(input: Buffer, jobId: string): Promise<string> {
  await fs.mkdir(rendersDir, { recursive: true });
  const target = path.join(rendersDir, `${jobId}.mp4`);
  const temp = `${target}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(temp, input, { flag: 'wx', mode: 0o640 });
  await fs.rename(temp, target);
  return target;
}

async function uploadR2(buffer: Buffer, jobId: string): Promise<string | undefined> {
  const target = process.env.R2_BUCKET_URL?.trim();
  if (!target) return undefined;
  const url = new URL(target.replace(/\/$/, '') + `/${encodeURIComponent(jobId)}.mp4`);
  if (url.protocol !== 'https:') throw new Error('R2_BUCKET_URL must use HTTPS.');
  const headers: Record<string, string> = { 'Content-Type': 'video/mp4' };
  if (process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY) {
    const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
    const bucket = process.env.R2_BUCKET_NAME;
    const account = process.env.R2_ACCOUNT_ID;
    if (!bucket || !account) throw new Error('R2_BUCKET_NAME and R2_ACCOUNT_ID are required for S3-compatible uploads.');
    const client = new S3Client({ region: 'auto', endpoint: `https://${account}.r2.cloudflarestorage.com`, credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY } });
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: `${jobId}.mp4`, Body: buffer, ContentType: 'video/mp4' }));
    return process.env.R2_PUBLIC_URL ? `${process.env.R2_PUBLIC_URL.replace(/\/$/, '')}/${encodeURIComponent(jobId)}.mp4` : url.toString();
  }
  // R2_BUCKET_URL can also be a presigned object PUT URL; never send credentials to arbitrary hosts.
  const response = await fetchWithTimeout(url.toString(), { method: 'PUT', headers, body: new Uint8Array(buffer) }, 90_000);
  if (!response.ok) throw new Error(`R2 upload failed (HTTP ${response.status}).`);
  return process.env.R2_PUBLIC_URL ? `${process.env.R2_PUBLIC_URL.replace(/\/$/, '')}/${encodeURIComponent(jobId)}.mp4` : url.toString();
}

export async function generateVideo(request: GenerationRequest): Promise<GenerationResult> {
  const jobId = `nexus-${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}`;
  const warnings: string[] = [];
  let video: Buffer | undefined;
  let provider = '';
  let fallback = false;
  const preferred = request.mode ?? (process.env.DEFAULT_ENGINE_MODE === 'oci' ? 'oci' : process.env.DEFAULT_ENGINE_MODE === 'webgpu' ? 'webgpu' : 'zerogpu');
  const attempts = preferred === 'oci' ? ['oci', 'zerogpu'] : preferred === 'webgpu' ? ['local', 'oci'] : ['zerogpu', 'oci'];
  for (const backend of attempts) {
    if (backend === 'local') break; // WebGPU rendering happens in the browser; server-side fallback remains deterministic MoviePy.
    if (!circuitAllows(backend)) { warnings.push(`${backend} circuit breaker is open; skipped.`); continue; }
    try {
      video = backend === 'zerogpu' ? await generateHf(request) : await generateOci(request, jobId);
      provider = backend; recordSuccess(backend); break;
    } catch (error) {
      recordFailure(backend);
      warnings.push(`${backend} failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (!video) {
    fallback = true; provider = 'moviepy-kinetic-storyboard';
    video = await renderKineticStoryboard(request, jobId);
  }
  const localPath = await postProcess(video, jobId);
  let r2Url: string | undefined;
  try { r2Url = await uploadR2(video, jobId); }
  catch (error) { warnings.push(`R2 upload was skipped: ${error instanceof Error ? error.message : String(error)}`); }
  return { jobId, provider, outputUrl: r2Url ?? `/renders/${jobId}.mp4`, localPath, fallback, ...(r2Url ? { r2Url } : {}), warnings };
}

export function circuitStatus(): Record<string, { failures: number; open: boolean; openUntil: number }> {
  return Object.fromEntries([...circuits].map(([key, value]) => [key, { failures: value.failures, open: value.openUntil > Date.now(), openUntil: value.openUntil }]));
}

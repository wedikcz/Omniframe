import { z } from 'zod';

export const ComputeBackendModeSchema = z.enum([
  'local_sim',
  'hf_gradio_space',
  'colab_tunnel',
]);
export type ComputeBackendMode = z.infer<typeof ComputeBackendModeSchema>;

export const EngineSettingsSchema = z.object({
  mode: ComputeBackendModeSchema,
  gradioSpaceUrl: z.string(),
  gradioApiName: z.string(),
  colabTunnelUrl: z.string(),
});
export type EngineSettingsConfig = z.infer<typeof EngineSettingsSchema>;

export interface EnginePingResult {
  ok: boolean;
  mode: ComputeBackendMode;
  targetUrl: string;
  latencyMs: number;
  engine: string;
  cudaAvailable: boolean;
  gpuName: string | null;
  hasServerHfToken: boolean;
  message: string;
}

export function createDefaultEngineSettings(): EngineSettingsConfig {
  return {
    mode: 'local_sim',
    gradioSpaceUrl: 'https://huggingface.co/spaces/Lightricks/ltx-video-distilled',
    gradioApiName: '/predict',
    colabTunnelUrl: '',
  };
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const trimmed = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!trimmed) return true;

  // Unwrap IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  const v4Mapped = trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;

  // IPv4 literal check
  const ipv4Parts = v4Mapped.split('.');
  if (ipv4Parts.length === 4 && ipv4Parts.every((p) => /^\d+$/.test(p))) {
    const octets = ipv4Parts.map(Number);
    if (octets.some((n) => n < 0 || n > 255)) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  // IPv6 reserved ranges
  if (trimmed === '::1' || trimmed === '::') return true;
  if (trimmed.startsWith('fe80:') || trimmed.startsWith('fc') || trimmed.startsWith('fd')) {
    return true;
  }

  return false;
}

const ALLOWED_TUNNEL_SUFFIXES = [
  '.trycloudflare.com',
  '.ngrok-free.app',
  '.ngrok-free.dev',
  '.ngrok.io',
  '.ngrok.app',
  '.loca.lt',
];

export function normalizeGradioSpaceOrigin(rawInput: string): string {
  const input = rawInput.trim();
  if (!input) {
    throw new Error('Hugging Face Space URL or slug is required.');
  }

  // Allow shorthand "owner/space"
  if (/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(input)) {
    const [owner, space] = input.split('/');
    const subdomain = `${owner}-${space}`.toLowerCase().replace(/[_.]/g, '-');
    return `https://${subdomain}.hf.space`;
  }

  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    throw new Error('Invalid Hugging Face Space URL format.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Hugging Face Space URL must use https://.');
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'huggingface.co' || host === 'www.huggingface.co') {
    const match = parsed.pathname.match(/^\/spaces\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)/);
    if (!match) {
      throw new Error('Hugging Face URL must point to /spaces/<owner>/<space>.');
    }
    const subdomain = `${match[1]}-${match[2]}`.toLowerCase().replace(/[_.]/g, '-');
    return `https://${subdomain}.hf.space`;
  }

  if (!host.endsWith('.hf.space') || host === '.hf.space') {
    throw new Error('Only Hugging Face Spaces (*.hf.space or huggingface.co/spaces/*) are permitted.');
  }

  return `https://${host}`;
}

export function validateColabTunnelUrl(rawUrl: string): string {
  const input = rawUrl.trim().replace(/\/+$/, '');
  if (!input) {
    throw new Error('Colab tunnel URL is required.');
  }

  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    throw new Error('Invalid Colab tunnel URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Tunnel URL must use https:// (e.g. https://xxxx.trycloudflare.com).');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    isPrivateOrReservedIp(host) ||
    !ALLOWED_TUNNEL_SUFFIXES.some((suffix) => host.endsWith(suffix) && host.length > suffix.length)
  ) {
    throw new Error(
      'Tunnel host must be a public *.trycloudflare.com or *.ngrok* HTTPS endpoint.'
    );
  }

  return parsed.origin;
}

export function buildGradioQueueUrls(spaceOrigin: string, apiName: string): {
  primaryCallUrl: string;
  legacyCallUrl: string;
  infoUrls: string[];
  cleanApiName: string;
} {
  const origin = spaceOrigin.replace(/\/+$/, '');
  const cleanApiName = apiName.trim().replace(/^\/+/, '') || 'predict';
  return {
    primaryCallUrl: `${origin}/gradio_api/call/${encodeURIComponent(cleanApiName)}`,
    legacyCallUrl: `${origin}/call/${encodeURIComponent(cleanApiName)}`,
    infoUrls: [`${origin}/gradio_api/info`, `${origin}/info`, `${origin}/config`],
    cleanApiName,
  };
}

export function parseGradioSseOutput(sseBody: string): {
  status: 'complete' | 'error' | 'pending';
  data: unknown[] | null;
  errorMessage: string | null;
} {
  const blocks = sseBody.split(/\r?\n\r?\n/);
  let lastData: unknown[] | null = null;
  let lastError: string | null = null;

  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    let eventName = '';
    let dataLine = '';

    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLine += line.slice(5).trim();
      }
    }

    if (eventName === 'complete' && dataLine) {
      try {
        const parsed = JSON.parse(dataLine);
        lastData = Array.isArray(parsed) ? parsed : [parsed];
        return { status: 'complete', data: lastData, errorMessage: null };
      } catch {
        return { status: 'complete', data: [dataLine], errorMessage: null };
      }
    }

    if (eventName === 'error') {
      lastError = dataLine || 'Gradio Space reported an execution error.';
      return { status: 'error', data: null, errorMessage: lastError };
    }
  }

  return { status: 'pending', data: lastData, errorMessage: lastError };
}

export function extractGradioVideoUrl(output: unknown[] | null): string | null {
  if (!Array.isArray(output)) return null;
  for (const item of output) {
    if (typeof item === 'string' && item.startsWith('https://')) {
      return item;
    }
    if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      if (typeof record.url === 'string' && record.url.startsWith('https://')) {
        return record.url;
      }
      if (record.video && typeof record.video === 'object') {
        const nested = record.video as Record<string, unknown>;
        if (typeof nested.url === 'string' && nested.url.startsWith('https://')) {
          return nested.url;
        }
      }
    }
  }
  return null;
}

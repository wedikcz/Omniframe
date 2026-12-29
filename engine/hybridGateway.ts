import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { EventEmitter } from 'node:events';
import { recordHybridEvent } from '../src/db/repository.ts';

export interface LiveHybridEvent {
  id: string;
  eventType: string;
  endpoint: string;
  method: string;
  source: 'studio' | 'gateway' | 'webhook' | 'system';
  statusCode: number;
  latencyMs: number;
  payloadSummary: string;
  webhookStatus: 'none' | 'delivered' | 'skipped' | 'failed';
  createdAt: string;
  userUid: string | null;
}

class HybridEventHub {
  private readonly emitter = new EventEmitter();
  private readonly buffer: LiveHybridEvent[] = [];

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  subscribe(listener: (ev: LiveHybridEvent) => void): () => void {
    this.emitter.on('hybrid', listener);
    return () => {
      this.emitter.off('hybrid', listener);
    };
  }

  getRecent(userUid: string | null, limit = 30): LiveHybridEvent[] {
    return this.buffer
      .filter((e) => !e.userUid || !userUid || e.userUid === userUid)
      .slice(0, limit);
  }

  async emit(input: {
    userId?: number | null;
    userUid?: string | null;
    webhookUrl?: string | null;
    eventType: string;
    endpoint: string;
    method: string;
    source: LiveHybridEvent['source'];
    statusCode: number;
    latencyMs: number;
    payloadSummary: string;
    dispatchWebhook?: boolean;
  }): Promise<LiveHybridEvent> {
    let webhookStatus: LiveHybridEvent['webhookStatus'] = 'none';
    if (input.dispatchWebhook && input.webhookUrl) {
      const ok = await dispatchSignedWebhook(input.webhookUrl, {
        eventType: input.eventType,
        endpoint: input.endpoint,
        method: input.method,
        statusCode: input.statusCode,
        summary: input.payloadSummary,
        timestamp: new Date().toISOString(),
      });
      webhookStatus = ok ? 'delivered' : 'failed';
    } else if (input.dispatchWebhook) {
      webhookStatus = 'skipped';
    }

    const ev: LiveHybridEvent = {
      id: crypto.randomUUID(),
      eventType: input.eventType,
      endpoint: input.endpoint,
      method: input.method,
      source: input.source,
      statusCode: input.statusCode,
      latencyMs: input.latencyMs,
      payloadSummary: input.payloadSummary.slice(0, 240),
      webhookStatus,
      createdAt: new Date().toISOString(),
      userUid: input.userUid ?? null,
    };

    this.buffer.unshift(ev);
    if (this.buffer.length > 80) {
      this.buffer.length = 80;
    }
    this.emitter.emit('hybrid', ev);

    void recordHybridEvent({
      userId: input.userId ?? null,
      eventType: ev.eventType,
      endpoint: ev.endpoint,
      method: ev.method,
      source: ev.source,
      statusCode: ev.statusCode,
      latencyMs: ev.latencyMs,
      payloadSummary: ev.payloadSummary,
      webhookStatus: ev.webhookStatus,
    });

    return ev;
  }
}

export const hybridEventHub = new HybridEventHub();

export function generateMasterStudioKey(): {
  rawKey: string;
  keyPrefix: string;
  keyHint: string;
  keyHash: string;
} {
  const randomPart = crypto.randomBytes(24).toString('base64url');
  const keyPrefix = 'of_master_';
  const rawKey = `${keyPrefix}${randomPart}`;
  const keyHint = `${keyPrefix}••••${rawKey.slice(-6)}`;
  const keyHash = hashStudioKey(rawKey);
  return { rawKey, keyPrefix, keyHint, keyHash };
}

export function hashStudioKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey.trim()).digest('hex');
}

function isPrivateIp(address: string): boolean {
  if (address === '::1' || address === '127.0.0.1' || address === '0.0.0.0') return true;
  if (net.isIPv4(address)) {
    const parts = address.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  }
  const low = address.toLowerCase();
  if (low.startsWith('fc') || low.startsWith('fd') || low.startsWith('fe80:')) return true;
  return false;
}

export async function validateSafeWebhookUrl(rawUrl: string): Promise<string> {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Webhook URL musí začínat https:// nebo http://');
  }
  if (parsed.hostname === 'localhost') {
    throw new Error('Webhook na localhost je z bezpečnostních důvodů zablokován.');
  }
  const records = await dns.lookup(parsed.hostname, { all: true });
  if (!records.length) {
    throw new Error('Nepodařilo se přeložit doménu webhooku.');
  }
  for (const r of records) {
    if (isPrivateIp(r.address)) {
      throw new Error('Privátní nebo interní IP adresy nejsou pro webhook povoleny.');
    }
  }
  return parsed.toString();
}

export async function dispatchSignedWebhook(
  webhookUrl: string,
  payload: Record<string, unknown>
): Promise<boolean> {
  try {
    const safeUrl = await validateSafeWebhookUrl(webhookUrl);
    const body = JSON.stringify(payload);
    const signingSecret = process.env['OMNIENGINE_WEBHOOK_SECRET'] || 'omniframe-hybrid-hmac';
    const signature = crypto
      .createHmac('sha256', signingSecret)
      .update(body)
      .digest('hex');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(safeUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-OmniFrame-Signature': `sha256=${signature}`,
          'X-OmniFrame-Event': String(payload['eventType'] || 'hybrid.event'),
        },
        body,
        redirect: 'manual',
        signal: controller.signal,
      });
      return res.ok;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

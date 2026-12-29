import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import { MODELS_REGISTRY, type StudioModelEntry } from '../src/config/models.registry.ts';

function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('fe80:')) return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrBlockedIp(lower.replace('::ffff:', ''));
    }
    return false;
  }
  return true;
}

export function normalizeSafeDomain(raw: string): string {
  let candidate = raw.trim().toLowerCase();
  if (candidate.startsWith('http://') || candidate.startsWith('https://')) {
    try {
      candidate = new URL(candidate).hostname.toLowerCase();
    } catch {
      throw new Error('Neplatná adresa nebo doména.');
    }
  }
  candidate = candidate.replace(/\.+$/, '').split('/')[0].split(':')[0];
  if (
    !candidate ||
    candidate.length > 253 ||
    net.isIP(candidate) !== 0 ||
    candidate === 'localhost' ||
    candidate.endsWith('.local') ||
    candidate.endsWith('.internal') ||
    !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(
      candidate
    )
  ) {
    throw new Error('Zadejte platnou veřejnou doménu (např. example.com). Privátní adresy a IP jsou blokovány.');
  }
  return candidate;
}

async function resolvePublicIpv4OrThrow(domain: string): Promise<string[]> {
  const addresses = await dns.lookup(domain, { all: true, verbatim: true });
  if (addresses.length === 0) {
    throw new Error(`Doména ${domain} nemá žádný DNS záznam.`);
  }
  for (const addr of addresses) {
    if (isPrivateOrBlockedIp(addr.address)) {
      throw new Error('Přístup k interním nebo privátním IP rozsahům je z bezpečnostních důvodů blokován.');
    }
  }
  return addresses.map((a) => a.address);
}

export async function runDnsOsint(rawDomain: string) {
  const domain = normalizeSafeDomain(rawDomain);
  const resolved = await resolvePublicIpv4OrThrow(domain);

  const safe = async <T>(fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch {
      return fallback;
    }
  };

  const [a, aaaa, mx, txt, ns, cname] = await Promise.all([
    safe(() => dns.resolve4(domain), [] as string[]),
    safe(() => dns.resolve6(domain), [] as string[]),
    safe(() => dns.resolveMx(domain), []),
    safe(() => dns.resolveTxt(domain), [] as string[][]),
    safe(() => dns.resolveNs(domain), [] as string[]),
    safe(() => dns.resolveCname(domain), [] as string[]),
  ]);

  return {
    domain,
    resolvedIps: resolved,
    records: {
      A: a,
      AAAA: aaaa,
      MX: mx.map((m) => ({ exchange: m.exchange, priority: m.priority })),
      TXT: txt.map((parts) => parts.join('')).slice(0, 15),
      NS: ns,
      CNAME: cname,
    },
    source: 'node:dns (veřejné DNS)',
    checkedAt: new Date().toISOString(),
  };
}

export async function runTlsOsint(rawDomain: string) {
  const domain = normalizeSafeDomain(rawDomain);
  await resolvePublicIpv4OrThrow(domain);

  return await new Promise<Record<string, unknown>>((resolve, reject) => {
    const socket = tls.connect(
      {
        host: domain,
        port: 443,
        servername: domain,
        rejectUnauthorized: false,
        timeout: 4500,
      },
      () => {
        const cert = socket.getPeerCertificate();
        const protocol = socket.getProtocol() || 'neznámý';
        const authorized = socket.authorized;
        const authError = socket.authorizationError ? String(socket.authorizationError) : null;
        socket.end();

        if (!cert || Object.keys(cert).length === 0) {
          return reject(new Error('Server neposkytl TLS certifikát.'));
        }
        const validToMs = cert.valid_to ? Date.parse(cert.valid_to) : NaN;
        const daysRemaining = Number.isNaN(validToMs)
          ? null
          : Math.round((validToMs - Date.now()) / 86_400_000);
        const sans = typeof cert.subjectaltname === 'string'
          ? cert.subjectaltname.split(',').map((s) => s.trim()).slice(0, 20)
          : [];

        resolve({
          domain,
          authorized,
          authorizationError: authError,
          protocol,
          subject: cert.subject?.CN || domain,
          issuer: cert.issuer?.O || cert.issuer?.CN || 'Neznámý vydavatel',
          validFrom: cert.valid_from || null,
          validTo: cert.valid_to || null,
          daysRemaining,
          sanCount: sans.length,
          sans,
          source: 'node:tls (živé ověření portu 443)',
          checkedAt: new Date().toISOString(),
        });
      }
    );

    socket.on('timeout', () => {
      socket.destroy();
      reject(new Error('Vypršel časový limit pro TLS spojení.'));
    });
    socket.on('error', (err) => {
      reject(new Error(`TLS kontrola selhala: ${err.message}`));
    });
  });
}

const SECURITY_HEADER_CHECKS: Array<{
  header: string;
  weight: number;
  advice: string;
}> = [
  {
    header: 'strict-transport-security',
    weight: 22,
    advice: 'Přidejte HSTS hlavičku pro vynucení HTTPS.',
  },
  {
    header: 'content-security-policy',
    weight: 25,
    advice: 'Definujte Content-Security-Policy (CSP) proti XSS.',
  },
  {
    header: 'x-frame-options',
    weight: 15,
    advice: 'Nastavte X-Frame-Options: DENY nebo SAMEORIGIN proti clickjackingu.',
  },
  {
    header: 'x-content-type-options',
    weight: 14,
    advice: 'Nastavte X-Content-Type-Options: nosniff.',
  },
  {
    header: 'referrer-policy',
    weight: 12,
    advice: 'Přidejte Referrer-Policy (např. strict-origin-when-cross-origin).',
  },
  {
    header: 'permissions-policy',
    weight: 12,
    advice: 'Omezte přístup k senzoru/kameře pomocí Permissions-Policy.',
  },
];

export async function runHttpHeadersOsint(rawDomain: string) {
  const domain = normalizeSafeDomain(rawDomain);
  await resolvePublicIpv4OrThrow(domain);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`https://${domain}/`, {
      method: 'HEAD',
      redirect: 'manual',
      signal: controller.signal,
      headers: { 'User-Agent': 'OmniFrame-OSINT-Scanner/1.0' },
    });

    const checks = SECURITY_HEADER_CHECKS.map((item) => {
      const value = res.headers.get(item.header);
      return {
        header: item.header,
        present: Boolean(value),
        value: value ? value.slice(0, 180) : null,
        weight: item.weight,
        advice: value ? 'OK' : item.advice,
      };
    });

    const score = checks.reduce((sum, c) => sum + (c.present ? c.weight : 0), 0);
    const rawHeaders: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      if (Object.keys(rawHeaders).length < 24) {
        rawHeaders[k] = v.slice(0, 180);
      }
    });

    return {
      domain,
      url: `https://${domain}/`,
      statusCode: res.status,
      score,
      grade: score >= 85 ? 'A' : score >= 65 ? 'B' : score >= 45 ? 'C' : 'D',
      checks,
      server: res.headers.get('server') || null,
      rawHeaders,
      source: 'Živý HTTPS HEAD požadavek (bez redirectů)',
      checkedAt: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function runRdapWhoisOsint(rawDomain: string) {
  const domain = normalizeSafeDomain(rawDomain);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5500);
  try {
    const res = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/rdap+json', 'User-Agent': 'OmniFrame-OSINT-Scanner/1.0' },
    });
    if (!res.ok) {
      throw new Error(`RDAP registr vrátil stav ${res.status} (doména může být bez veřejného RDAP).`);
    }
    const data = (await res.json()) as Record<string, unknown>;
    const events = Array.isArray(data['events'])
      ? (data['events'] as Array<{ eventAction?: string; eventDate?: string }>).map((e) => ({
          action: e.eventAction || 'událost',
          date: e.eventDate || '',
        }))
      : [];
    const nameservers = Array.isArray(data['nameservers'])
      ? (data['nameservers'] as Array<{ ldhName?: string }>)
          .map((n) => n.ldhName)
          .filter((x): x is string => Boolean(x))
      : [];
    const entities = Array.isArray(data['entities'])
      ? (data['entities'] as Array<{ roles?: string[]; vcardArray?: unknown[] }>)
      : [];
    const registrar = entities.find((e) => e.roles?.includes('registrar'));
    let registrarName: string | null = null;
    if (registrar && Array.isArray(registrar.vcardArray) && Array.isArray(registrar.vcardArray[1])) {
      const fnEntry = (registrar.vcardArray[1] as Array<unknown[]>).find((entry) => entry[0] === 'fn');
      if (fnEntry && typeof fnEntry[3] === 'string') registrarName = fnEntry[3];
    }

    return {
      domain,
      handle: typeof data['handle'] === 'string' ? data['handle'] : null,
      status: Array.isArray(data['status']) ? data['status'] : [],
      registrar: registrarName,
      nameservers,
      events,
      source: 'Veřejné RDAP.org API (zdarma, bez klíče)',
      checkedAt: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export interface HfModelResult {
  id: string;
  author: string;
  pipelineTag: string | null;
  downloads: number;
  likes: number;
  license: string;
  lastModified: string | null;
  tags: string[];
  url: string;
}

export async function searchHuggingFaceModels(params: {
  query: string;
  task?: string;
  limit?: number;
}): Promise<HfModelResult[]> {
  const q = params.query.trim().slice(0, 100);
  const limit = Math.max(1, Math.min(24, params.limit || 12));
  const url = new URL('https://huggingface.co/api/models');
  if (q) url.searchParams.set('search', q);
  if (params.task && params.task !== 'all') url.searchParams.set('filter', params.task);
  url.searchParams.set('sort', 'downloads');
  url.searchParams.set('direction', '-1');
  url.searchParams.set('limit', String(limit));

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(url.toString(), {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'OmniFrame-Studio/1.0' },
    });
    if (!res.ok) {
      throw new Error(`HuggingFace API vrátilo stav ${res.status}.`);
    }
    const items = (await res.json()) as Array<Record<string, unknown>>;
    return items.map((item) => {
      const id = typeof item['id'] === 'string' ? item['id'] : String(item['modelId'] || '');
      const tags = Array.isArray(item['tags'])
        ? item['tags'].filter((t): t is string => typeof t === 'string')
        : [];
      const licenseTag = tags.find((t) => t.startsWith('license:'));
      return {
        id,
        author: id.includes('/') ? id.split('/')[0] : 'komunita',
        pipelineTag: typeof item['pipeline_tag'] === 'string' ? item['pipeline_tag'] : null,
        downloads: typeof item['downloads'] === 'number' ? item['downloads'] : 0,
        likes: typeof item['likes'] === 'number' ? item['likes'] : 0,
        license: licenseTag ? licenseTag.replace('license:', '') : 'neurčena',
        lastModified: typeof item['lastModified'] === 'string' ? item['lastModified'] : null,
        tags: tags.slice(0, 6),
        url: `https://huggingface.co/${encodeURI(id)}`,
      };
    });
  } finally {
    clearTimeout(timeout);
  }
}

export interface SmartRecommendation {
  id: string;
  title: string;
  reason: string;
  targetMode: 'cinema' | 'dreamina' | 'canvas' | 'audio' | 'lora' | 'graph' | 'tools' | 'api';
  modelId?: string;
  origin: 'open_weight' | 'osint' | 'self_hosted' | 'browser';
  badge: string;
  score: number;
}

const TASK_TOOL_CATALOG: Array<{
  keywords: string[];
  rec: Omit<SmartRecommendation, 'score'>;
}> = [
  {
    keywords: ['video', 'klip', 'film', 'animac', 'seedance', 'dron', 'scén', 'start', 'end'],
    rec: {
      id: 'rec-seedance',
      title: 'OWN-Seedance 2.5 PRO (Kino)',
      reason: 'Start/End snímky, reference postavy, nativní zvuk a batch 1–8 variant zdarma.',
      targetMode: 'cinema',
      modelId: 'own-seedance-2.5-pro',
      origin: 'open_weight',
      badge: 'Open-Weight · Zdarma',
    },
  },
  {
    keywords: ['střih', 'capcut', 'dreamina', 'reels', 'tiktok', 'shorts', 'titulk', 'beat', 'sestřih', 'avatar'],
    rec: {
      id: 'rec-dreamina',
      title: 'Dreamina Studio (CapCut klon)',
      reason: 'Více-stopá časová osa, AI titulky, Lip-Sync Avatar, Motion Brush a export pro sítě.',
      targetMode: 'dreamina',
      origin: 'browser',
      badge: 'Zdarma · Bez vodoznaku',
    },
  },
  {
    keywords: ['dns', 'ssl', 'tls', 'certifikát', 'whois', 'rdap', 'hlavičk', 'domén', 'osint', 'bezpečnost', 'web'],
    rec: {
      id: 'rec-osint',
      title: 'OSINT Analýza domény & bezpečnosti',
      reason: 'Živé DNS záznamy, TLS certifikát, HTTP security skóre a RDAP/WHOIS bez placených klíčů.',
      targetMode: 'tools',
      origin: 'osint',
      badge: 'OSINT · Reálná data',
    },
  },
  {
    keywords: ['exif', 'metadat', 'gps', 'fotk', 'soukromí', 'očist', 'smazat metadata'],
    rec: {
      id: 'rec-exif',
      title: 'EXIF inspektor & čistič metadat',
      reason: 'Běží 100% v prohlížeči bez odesílání obrázku na server.',
      targetMode: 'tools',
      origin: 'browser',
      badge: 'Prohlížeč · Soukromí',
    },
  },
  {
    keywords: ['přepis', 'whisper', 'audio na text', 'stt', 'řeč', 'titulky z videa', 'transkrib'],
    rec: {
      id: 'rec-whisper',
      title: 'Whisper Large v3 Turbo (MIT)',
      reason: 'Přesný český přepis řeči na text včetně časových značek pro titulky.',
      targetMode: 'tools',
      modelId: 'whisper-large-v3-turbo',
      origin: 'open_weight',
      badge: 'MIT · Open-Weight',
    },
  },
  {
    keywords: ['kód', 'program', 'python', 'fastapi', 'api', 'skript', 'debug', 'qwen', 'coder'],
    rec: {
      id: 'rec-coder',
      title: 'Qwen 2.5 Coder 32B (Ollama / LM Studio)',
      reason: 'Nejsilnější open-weight model na kód, API endpointy a refaktoring zcela zdarma.',
      targetMode: 'tools',
      modelId: 'qwen25-coder-32b',
      origin: 'open_weight',
      badge: 'Apache-2.0 · Ollama',
    },
  },
  {
    keywords: ['přemýšl', 'logik', 'deepseek', 'r1', 'analýz', 'plán', 'výzkum', 'reasoning'],
    rec: {
      id: 'rec-r1',
      title: 'DeepSeek-R1 Distill 14B (MIT)',
      reason: 'Lokální reasoning model pro složitou analýzu, OSINT syntézu a strategie.',
      targetMode: 'tools',
      modelId: 'deepseek-r1-14b',
      origin: 'open_weight',
      badge: 'MIT · Ollama',
    },
  },
  {
    keywords: ['3d', 'mesh', 'glb', 'obj', 'hunyuan3d', 'trellis', 'model'],
    rec: {
      id: 'rec-3d',
      title: 'Hunyuan3D 2.0 & Microsoft TRELLIS',
      reason: 'Převod obrázku na texturovaný 3D model (GLB/OBJ/PLY) přes ComfyUI zdarma.',
      targetMode: 'tools',
      modelId: 'trellis-3d',
      origin: 'open_weight',
      badge: 'MIT · 3D Open-Weight',
    },
  },
  {
    keywords: ['pozadí', 'rmbg', 'vyřízn', 'transparent', 'png', 'produkt'],
    rec: {
      id: 'rec-rmbg',
      title: 'BRIA RMBG-2.0 (Odebrání pozadí)',
      reason: 'Přesné vyříznutí objektu a vlasů bez vodoznaku a předplatného.',
      targetMode: 'tools',
      modelId: 'rmbg-2.0',
      origin: 'open_weight',
      badge: 'Open-Weight',
    },
  },
  {
    keywords: ['pdf', 'ocr', 'dokument', 'tabulk', 'markdown', 'docling', 'sken'],
    rec: {
      id: 'rec-ocr',
      title: 'PaddleOCR + Docling (PDF → Markdown)',
      reason: 'Vytěžení textu, tabulek a struktury z PDF/obrázků do čistého Markdownu.',
      targetMode: 'tools',
      modelId: 'paddleocr-docling',
      origin: 'open_weight',
      badge: 'Apache-2.0 · OCR',
    },
  },
  {
    keywords: ['huggingface', 'licenc', 'open-weight', 'stáhnout', 'repo', 'hledat model'],
    rec: {
      id: 'rec-hf',
      title: 'Vyhledávač HuggingFace + kontrola licencí',
      reason: 'Živé vyhledání veřejných modelů, stažení a ověření licence (MIT / Apache-2.0).',
      targetMode: 'tools',
      origin: 'osint',
      badge: 'HuggingFace · Živé API',
    },
  },
  {
    keywords: ['hlas', 'tts', 'mluv', 'kokoro', 'f5', 'dabing', 'namluv', 'hudb', 'sfx'],
    rec: {
      id: 'rec-tts',
      title: 'Kokoro-82M TTS / F5-TTS / ACE-Step',
      reason: 'Rychlá lokální syntéza hlasu, hudby i zvukových efektů úplně zdarma.',
      targetMode: 'audio',
      modelId: 'kokoro-82m-tts',
      origin: 'open_weight',
      badge: 'Apache-2.0 · Zvuk',
    },
  },
  {
    keywords: ['obrázek', 'foto', 'flux', 'plátno', 'inpaint', 'upravit', 'kontext'],
    rec: {
      id: 'rec-flux',
      title: 'FLUX.1 Kontext Open & SDXL Inpaint',
      reason: 'Self-hosted generování a úpravy obrázků bez placeného API.',
      targetMode: 'canvas',
      modelId: 'flux-kontext-open',
      origin: 'open_weight',
      badge: 'Open-Weight · Obraz',
    },
  },
];

export function recommendFreeTools(query: string): {
  query: string;
  recommendations: SmartRecommendation[];
  matchingModels: StudioModelEntry[];
} {
  const q = query.trim().toLowerCase();
  const recommendations: SmartRecommendation[] = TASK_TOOL_CATALOG.map((item) => {
    const score = q
      ? item.keywords.reduce((s, kw) => s + (q.includes(kw) || kw.includes(q) ? 10 : 0), 0) +
        (item.rec.title.toLowerCase().includes(q) ? 8 : 0) +
        (item.rec.reason.toLowerCase().includes(q) ? 4 : 0)
      : 5;
    return { ...item.rec, score };
  })
    .filter((r) => (q ? r.score > 0 : true))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const matchingModels = MODELS_REGISTRY.filter((m) => {
    if (!q) return m.origin === 'open_weight';
    return (
      m.name.toLowerCase().includes(q) ||
      m.description.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q) ||
      m.highlights.some((h) => h.toLowerCase().includes(q)) ||
      (m.license && m.license.toLowerCase().includes(q))
    );
  }).slice(0, 6);

  return {
    query: query.trim(),
    recommendations:
      recommendations.length > 0
        ? recommendations
        : TASK_TOOL_CATALOG.slice(0, 4).map((i) => ({ ...i.rec, score: 1 })),
    matchingModels,
  };
}

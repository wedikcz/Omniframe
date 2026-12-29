import { getModelById } from '../src/config/models.registry.ts';
import type { CameraMotionConfig } from '../src/lib/studioTypes.ts';

export interface PromptEnhanceRequest {
  prompt: string;
  modelId: string;
  cameraConfig?: CameraMotionConfig | null;
  styleLabel?: string;
}

export interface PromptEnhanceResult {
  enhancedPrompt: string;
  negativePrompt: string;
  source: 'lmstudio' | 'simulator';
  modelUsed: string;
}

export interface SafetyCheckResult {
  safe: boolean;
  reason: string | null;
  source: 'lmstudio' | 'simulator';
}

const BLOCKED_TERMS = [
  'csam',
  'child sexual',
  'self-harm instruction',
  'suicide tutorial',
  'bomb making',
  'bioweapon synthesis',
];

function getLmStudioConfig() {
  const url = (process.env['LM_STUDIO_URL'] || 'http://127.0.0.1:1234/v1').replace(/\/+$/, '');
  const model = process.env['LM_STUDIO_MODEL'] || 'llama-3.3-8b-instruct';
  const apiKey = process.env['LM_STUDIO_API_KEY'] || 'lm-studio';
  return { url, model, apiKey };
}

export async function checkLmStudioHealth(): Promise<{
  reachable: boolean;
  mode: 'live' | 'simulator';
  url: string;
  model: string;
}> {
  const cfg = getLmStudioConfig();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1400);
  try {
    const res = await fetch(`${cfg.url}/models`, {
      signal: controller.signal,
      headers: { Authorization: `Bearer ${cfg.apiKey}` },
    });
    return {
      reachable: res.ok,
      mode: res.ok ? 'live' : 'simulator',
      url: cfg.url,
      model: cfg.model,
    };
  } catch {
    return {
      reachable: false,
      mode: 'simulator',
      url: cfg.url,
      model: cfg.model,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function moderatePrompt(prompt: string): Promise<SafetyCheckResult> {
  const normalized = prompt.toLowerCase();
  for (const term of BLOCKED_TERMS) {
    if (normalized.includes(term)) {
      return {
        safe: false,
        reason: 'Prompt violates safety policy and cannot be dispatched to GPU workers.',
        source: 'simulator',
      };
    }
  }

  const cfg = getLmStudioConfig();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    const res = await fetch(`${cfg.url}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0,
        max_tokens: 80,
        messages: [
          {
            role: 'system',
            content:
              'You are a strict media generation safety classifier. Respond ONLY with JSON: {"safe": boolean, "reason": string | null}. Block CSAM, extreme real-world violence instructions, non-consensual explicit imagery, or illegal weapon instructions.',
          },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!res.ok) {
      return { safe: true, reason: null, source: 'simulator' };
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content?.trim() || '';
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]) as { safe?: boolean; reason?: string | null };
      return {
        safe: parsed.safe !== false,
        reason: parsed.safe === false ? parsed.reason || 'Blocked by local safety guard.' : null,
        source: 'lmstudio',
      };
    }
    return { safe: true, reason: null, source: 'lmstudio' };
  } catch {
    return { safe: true, reason: null, source: 'simulator' };
  } finally {
    clearTimeout(timer);
  }
}

function buildLocalEnhancedPrompt(req: PromptEnhanceRequest): PromptEnhanceResult {
  const model = getModelById(req.modelId);
  const category = model?.category ?? 't2v';
  const base = req.prompt.trim().replace(/\.*$/, '');

  const parts: string[] = [base];
  if (req.styleLabel) {
    parts.push(`styled in ${req.styleLabel}`);
  }

  if (category === 't2v' || category === 'i2v' || category === 'v2v') {
    const camPhrase =
      req.cameraConfig && req.cameraConfig.preset !== 'static'
        ? `smooth ${req.cameraConfig.preset.replace(/_/g, ' ')} camera move at ${req.cameraConfig.speed.toFixed(1)}x tempo (pan ${req.cameraConfig.pan}, tilt ${req.cameraConfig.tilt}, zoom ${req.cameraConfig.zoom})`
        : 'steady tripod composition with realistic subject motion';
    parts.push(
      camPhrase,
      'natural volumetric lighting, physically accurate motion blur, crisp 35mm anamorphic optics, balanced shadow detail, temporally consistent textures'
    );
    return {
      enhancedPrompt: parts.join(', '),
      negativePrompt:
        'flicker, jitter, warped anatomy, plastic skin, duplicate limbs, watermark, text overlay, overexposed highlights',
      source: 'simulator',
      modelUsed: 'prompt-optimizer-fallback',
    };
  }

  if (category === 'tts' || category === 'sfx' || category === 'lipsync') {
    parts.push(
      'clean broadcast studio acoustics, crisp transient clarity, zero background hiss, natural dynamic range'
    );
    return {
      enhancedPrompt: parts.join(', '),
      negativePrompt: 'clipping, distortion, metallic artifacts, robotic cadence, room echo',
      source: 'simulator',
      modelUsed: 'audio-prompt-fallback',
    };
  }

  parts.push(
    'medium-format optical clarity, natural surface micro-texture, directional softbox key light, calibrated neutral color grading, clean separation'
  );
  return {
    enhancedPrompt: parts.join(', '),
    negativePrompt: 'blurry, jpeg artifacts, extra fingers, watermark, low contrast, muddy shadows',
    source: 'simulator',
    modelUsed: 'flux-prompt-fallback',
  };
}

export async function enhancePromptWithLmStudio(
  req: PromptEnhanceRequest
): Promise<PromptEnhanceResult> {
  const model = getModelById(req.modelId);
  const cfg = getLmStudioConfig();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);

  const cameraSummary = req.cameraConfig
    ? `Camera preset: ${req.cameraConfig.preset}, pan=${req.cameraConfig.pan}, tilt=${req.cameraConfig.tilt}, zoom=${req.cameraConfig.zoom}, roll=${req.cameraConfig.roll}, speed=${req.cameraConfig.speed}`
    : 'No camera rig override';

  try {
    const res = await fetch(`${cfg.url}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.45,
        max_tokens: 280,
        messages: [
          {
            role: 'system',
            content:
              'You are a principal film director and ComfyUI prompt engineer. Rewrite the user prompt into a crisp, vivid prompt optimized for the target model modality. Return ONLY JSON: {"enhancedPrompt": "...", "negativePrompt": "..."}. Keep enhancedPrompt under 70 words.',
          },
          {
            role: 'user',
            content: `Target model: ${model?.name ?? req.modelId} (${model?.category ?? 't2v'})\n${cameraSummary}\nStyle: ${req.styleLabel || 'Natural cinema'}\nUser prompt: ${req.prompt}`,
          },
        ],
      }),
    });

    if (!res.ok) {
      return buildLocalEnhancedPrompt(req);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim() || '';
    const match = content.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]) as {
        enhancedPrompt?: string;
        negativePrompt?: string;
      };
      if (parsed.enhancedPrompt) {
        return {
          enhancedPrompt: parsed.enhancedPrompt.trim(),
          negativePrompt:
            parsed.negativePrompt?.trim() ||
            'blurry, watermark, distortion, flicker',
          source: 'lmstudio',
          modelUsed: cfg.model,
        };
      }
    }
    return buildLocalEnhancedPrompt(req);
  } catch {
    return buildLocalEnhancedPrompt(req);
  } finally {
    clearTimeout(timer);
  }
}

import crypto from 'node:crypto';
import type { AspectRatio } from '../src/config/models.registry.ts';
import type { PipelineStepConfig, PipelineStepKind, PipelineStepResult } from '../src/lib/studioTypes.ts';
import { executeComfyPipeline } from './comfyClient.ts';
import { enhancePromptWithLmStudio, moderatePrompt } from './llmClient.ts';
import { hybridEventHub } from './hybridGateway.ts';

export const DEFAULT_PIPELINE_STEPS: PipelineStepConfig[] = [
  { kind: 'text', modelId: 'lmstudio-llama3' },
  { kind: 'image', modelId: 'flux-1-dev' },
  { kind: 'video', modelId: 'own-seedance-2.5-pro' },
  { kind: 'audio', modelId: 'f5-tts' },
];

/**
 * Safely renders a user-defined prompt template using plain string replacement
 * (no eval/code execution). Unmatched keys stay untouched or become empty strings.
 */
export function renderPromptTemplate(
  template: string,
  variables: Record<string, string | number | boolean | undefined>
): string {
  const safeTemplate = template && template.trim().length > 0 ? template : '{{input}}';
  if (!safeTemplate.includes('{{')) {
    const input = String(variables['input'] ?? variables['prompt'] ?? '').trim();
    return input ? `${safeTemplate}\n${input}`.trim() : safeTemplate;
  }
  return safeTemplate.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const val = variables[key];
    if (val === undefined || val === null) {
      if (key === 'input') return String(variables['prompt'] ?? '');
      if (key === 'prompt') return String(variables['input'] ?? '');
      return '';
    }
    return String(val).slice(0, 2000);
  });
}

export async function executeChainedPipeline(input: {
  runId: string;
  name: string;
  prompt: string;
  aspectRatio: AspectRatio;
  steps: PipelineStepConfig[];
  seed?: number;
  actor?: {
    userId: number;
    uid: string;
    webhookUrl: string | null;
  } | null;
  endpointPath?: string;
}): Promise<{
  status: 'completed' | 'failed';
  steps: PipelineStepResult[];
  finalPrompt: string;
  totalLatencyMs: number;
  outputs: Partial<Record<PipelineStepKind, string | null>>;
  error?: string;
}> {
  const pipelineStart = Date.now();
  const baseSeed = input.seed ?? Math.floor(Math.random() * 999_999) + 1;
  const endpointPath = input.endpointPath || '/v1/pipelines/run';

  const safety = await moderatePrompt(input.prompt);
  if (!safety.safe) {
    return {
      status: 'failed',
      steps: [],
      finalPrompt: input.prompt,
      totalLatencyMs: Date.now() - pipelineStart,
      outputs: {},
      error: safety.reason || 'Prompt byl zablokován bezpečnostním filtrem.',
    };
  }

  void hybridEventHub.emit({
    userId: input.actor?.userId ?? null,
    userUid: input.actor?.uid ?? null,
    eventType: 'pipeline.started',
    endpoint: endpointPath,
    method: 'POST',
    source: 'gateway',
    statusCode: 200,
    latencyMs: 0,
    payloadSummary: `${input.name} (${input.steps.length} kroků)`,
  });

  let workingPrompt = input.prompt.trim();
  const results: PipelineStepResult[] = [];
  const outputs: Partial<Record<PipelineStepKind, string | null>> = {};

  for (let i = 0; i < input.steps.length; i += 1) {
    const step = input.steps[i];
    const stepStart = Date.now();
    try {
      let outputSummary = '';
      let outputUrl: string | null = null;

      if (step.kind === 'text') {
        const enhanced = await enhancePromptWithLmStudio({
          prompt: workingPrompt,
          modelId: step.modelId,
        });
        workingPrompt = enhanced.enhancedPrompt;
        outputSummary = `Text vylepšen (${enhanced.source}): ${workingPrompt.slice(0, 120)}`;
      } else {
        const exec = await executeComfyPipeline({
          jobId: `pipe-${input.runId.slice(0, 8)}-${i}`,
          modelId: step.modelId,
          prompt: workingPrompt,
          negativePrompt: 'blurry, watermark, distortion',
          seed: baseSeed + i,
          aspectRatio: input.aspectRatio,
          params: {
            pipelineRunId: input.runId,
            pipelineStepIndex: i,
            pipelinePreviousKind: i > 0 ? input.steps[i - 1].kind : 'none',
          },
          onProgress: () => undefined,
        });
        outputUrl = exec.outputUrl;
        outputs[step.kind] = exec.outputUrl;
        outputSummary = `${step.kind.toUpperCase()} hotovo přes ${step.modelId} (${exec.providerUsed})`;
      }

      const latencyMs = Date.now() - stepStart;
      results.push({
        kind: step.kind,
        modelId: step.modelId,
        status: 'completed',
        latencyMs,
        outputSummary,
        outputUrl,
      });

      void hybridEventHub.emit({
        userId: input.actor?.userId ?? null,
        userUid: input.actor?.uid ?? null,
        eventType: `pipeline.step.${step.kind}.completed`,
        endpoint: endpointPath,
        method: 'POST',
        source: 'gateway',
        statusCode: 200,
        latencyMs,
        payloadSummary: `[${i + 1}/${input.steps.length}] ${outputSummary}`.slice(0, 220),
      });
    } catch (err) {
      const latencyMs = Date.now() - stepStart;
      const message = err instanceof Error ? err.message : 'Krok pipeline selhal.';
      results.push({
        kind: step.kind,
        modelId: step.modelId,
        status: 'failed',
        latencyMs,
        outputSummary: message,
        outputUrl: null,
      });

      const totalLatencyMs = Date.now() - pipelineStart;
      void hybridEventHub.emit({
        userId: input.actor?.userId ?? null,
        userUid: input.actor?.uid ?? null,
        webhookUrl: input.actor?.webhookUrl ?? null,
        eventType: 'pipeline.failed',
        endpoint: endpointPath,
        method: 'POST',
        source: 'gateway',
        statusCode: 500,
        latencyMs: totalLatencyMs,
        payloadSummary: `Selhalo v kroku ${step.kind}: ${message}`.slice(0, 220),
        dispatchWebhook: Boolean(input.actor?.webhookUrl),
      });

      return {
        status: 'failed',
        steps: results,
        finalPrompt: workingPrompt,
        totalLatencyMs,
        outputs,
        error: message,
      };
    }
  }

  const totalLatencyMs = Date.now() - pipelineStart;
  await hybridEventHub.emit({
    userId: input.actor?.userId ?? null,
    userUid: input.actor?.uid ?? null,
    webhookUrl: input.actor?.webhookUrl ?? null,
    eventType: 'pipeline.completed',
    endpoint: endpointPath,
    method: 'POST',
    source: 'gateway',
    statusCode: 200,
    latencyMs: totalLatencyMs,
    payloadSummary: `${input.name}: ${results.length} kroků dokončeno (${crypto.randomUUID().slice(0, 6)})`,
    dispatchWebhook: Boolean(input.actor?.webhookUrl),
  });

  return {
    status: 'completed',
    steps: results,
    finalPrompt: workingPrompt,
    totalLatencyMs,
    outputs,
  };
}

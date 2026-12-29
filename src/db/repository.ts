import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  communityRemixes,
  creditLedger,
  customAiTools,
  customEndpoints,
  dreaminaProjects,
  dreaminaTemplates,
  generationJobs,
  hybridEvents,
  loraModels,
  pipelineRuns,
  studioKeys,
  users,
} from './schema.ts';
import type {
  AiToolOrigin,
  CameraMotionConfig,
  CommunityRemixDTO,
  CustomAiToolDTO,
  CustomEndpointDTO,
  CustomEndpointTargetType,
  DreaminaAudioTrack,
  DreaminaAvatarConfig,
  DreaminaCaptionItem,
  DreaminaExportPresetId,
  DreaminaMotionStroke,
  DreaminaProjectDTO,
  DreaminaTemplateDTO,
  DreaminaVideoClip,
  GenerationJobDTO,
  LoraModelDTO,
  PipelineRunDTO,
  PipelineStepConfig,
  PipelineStepResult,
  StudioMode,
} from '../lib/studioTypes.ts';
import { DEFAULT_AVATAR_CONFIG, OFFICIAL_DREAMINA_TEMPLATES } from '../config/dreamina.data.ts';
import type { AspectRatio, ModelCategory } from '../config/models.registry.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const safeName = (displayName || email.split('@')[0] || 'Creator').slice(0, 80);
    const result = await db
      .insert(users)
      .values({ uid, email, displayName: safeName, credits: 250 })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName: safeName, updatedAt: new Date() },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function adjustUserCredits(params: {
  userId: number;
  delta: number;
  reason: string;
  jobId?: string;
}): Promise<number> {
  try {
    return await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ credits: users.credits })
        .from(users)
        .where(eq(users.id, params.userId));
      if (!current) {
        throw new Error('Account record not found');
      }
      const nextBalance = current.credits + params.delta;
      if (nextBalance < 0) {
        throw new Error('INSUFFICIENT_CREDITS');
      }
      await tx
        .update(users)
        .set({ credits: nextBalance, updatedAt: new Date() })
        .where(eq(users.id, params.userId));
      await tx.insert(creditLedger).values({
        userId: params.userId,
        jobId: params.jobId ?? null,
        delta: params.delta,
        reason: params.reason,
        balanceAfter: nextBalance,
      });
      return nextBalance;
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'INSUFFICIENT_CREDITS') {
      throw error;
    }
    console.error('Credit adjustment failed:', error);
    throw new Error('Failed to update credits. Please try again later.', { cause: error });
  }
}

function mapJobRow(row: typeof generationJobs.$inferSelect): GenerationJobDTO {
  return {
    id: row.id,
    modelId: row.modelId,
    mode: row.mode as StudioMode,
    category: row.category as ModelCategory,
    status: row.status as GenerationJobDTO['status'],
    progress: row.progress,
    activeNode: row.activeNode,
    prompt: row.prompt,
    negativePrompt: row.negativePrompt,
    seed: row.seed,
    aspectRatio: row.aspectRatio as AspectRatio,
    creditCost: row.creditCost,
    cameraConfig: (row.cameraConfig as CameraMotionConfig | null) ?? null,
    loraId: row.loraId ?? null,
    loraWeight: row.loraWeight,
    params: (row.params as Record<string, string | number | boolean>) ?? {},
    outputUrl: row.outputUrl ?? null,
    comparisonUrl: row.comparisonUrl ?? null,
    previewNote: row.previewNote ?? null,
    providerUsed: row.providerUsed as GenerationJobDTO['providerUsed'],
    errorMessage: row.errorMessage ?? null,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  };
}

export async function createGenerationJobRecord(input: {
  userId: number;
  modelId: string;
  mode: StudioMode;
  category: ModelCategory;
  prompt: string;
  negativePrompt: string;
  seed: number;
  aspectRatio: AspectRatio;
  creditCost: number;
  cameraConfig: CameraMotionConfig | null;
  loraId: string | null;
  loraWeight: number;
  params: Record<string, string | number | boolean>;
  providerUsed: GenerationJobDTO['providerUsed'];
}): Promise<GenerationJobDTO> {
  try {
    const [inserted] = await db
      .insert(generationJobs)
      .values({
        userId: input.userId,
        modelId: input.modelId,
        mode: input.mode,
        category: input.category,
        status: 'queued',
        progress: 0,
        activeNode: 'Queued',
        prompt: input.prompt,
        negativePrompt: input.negativePrompt,
        seed: input.seed,
        aspectRatio: input.aspectRatio,
        creditCost: input.creditCost,
        cameraConfig: input.cameraConfig as unknown as Record<string, unknown> | null,
        loraId: input.loraId,
        loraWeight: input.loraWeight,
        params: input.params,
        providerUsed: input.providerUsed,
      })
      .returning();
    return mapJobRow(inserted);
  } catch (error) {
    console.error('Failed to insert generation job:', error);
    throw new Error('Failed to persist generation job.', { cause: error });
  }
}

export async function updateGenerationJobRecord(
  jobId: string,
  patch: Partial<{
    status: GenerationJobDTO['status'];
    progress: number;
    activeNode: string;
    outputUrl: string | null;
    comparisonUrl: string | null;
    previewNote: string | null;
    providerUsed: GenerationJobDTO['providerUsed'];
    errorMessage: string | null;
    completedAt: Date | null;
  }>
): Promise<GenerationJobDTO | null> {
  try {
    const [updated] = await db
      .update(generationJobs)
      .set(patch)
      .where(eq(generationJobs.id, jobId))
      .returning();
    return updated ? mapJobRow(updated) : null;
  } catch (error) {
    console.error('Failed to update generation job:', error);
    throw new Error('Failed to update generation job.', { cause: error });
  }
}

export async function listGenerationJobsForUid(uid: string, limit = 30): Promise<GenerationJobDTO[]> {
  try {
    const rows = await db
      .select({ job: generationJobs })
      .from(generationJobs)
      .innerJoin(users, eq(generationJobs.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(generationJobs.createdAt))
      .limit(limit);
    return rows.map((r) => mapJobRow(r.job));
  } catch (error) {
    console.error('Failed to list generation jobs:', error);
    throw new Error('Failed to load generation history.', { cause: error });
  }
}

export async function deleteGenerationJobForUser(
  userId: number,
  jobId: string
): Promise<boolean> {
  try {
    const deleted = await db
      .delete(generationJobs)
      .where(and(eq(generationJobs.id, jobId), eq(generationJobs.userId, userId)))
      .returning({ id: generationJobs.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Failed to delete generation job:', error);
    throw new Error('Nepodařilo se smazat úlohu.', { cause: error });
  }
}

export async function listCreditLedgerForUid(uid: string, limit = 25) {
  try {
    return await db
      .select({
        id: creditLedger.id,
        jobId: creditLedger.jobId,
        delta: creditLedger.delta,
        reason: creditLedger.reason,
        balanceAfter: creditLedger.balanceAfter,
        createdAt: creditLedger.createdAt,
      })
      .from(creditLedger)
      .innerJoin(users, eq(creditLedger.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(creditLedger.createdAt))
      .limit(limit);
  } catch (error) {
    console.error('Failed to fetch credit ledger:', error);
    throw new Error('Failed to load credit history.', { cause: error });
  }
}

function mapLoraRow(row: typeof loraModels.$inferSelect): LoraModelDTO {
  return {
    id: row.id,
    name: row.name,
    triggerWord: row.triggerWord,
    baseModel: row.baseModel,
    status: row.status as LoraModelDTO['status'],
    progress: row.progress,
    datasetCount: row.datasetCount,
    steps: row.steps,
    learningRate: row.learningRate,
    networkDim: row.networkDim,
    artifactUrl: row.artifactUrl ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function createLoraModelRecord(input: {
  userId: number;
  name: string;
  triggerWord: string;
  baseModel: string;
  datasetCount: number;
  steps: number;
  learningRate: number;
  networkDim: number;
}): Promise<LoraModelDTO> {
  try {
    const [inserted] = await db
      .insert(loraModels)
      .values({
        userId: input.userId,
        name: input.name,
        triggerWord: input.triggerWord,
        baseModel: input.baseModel,
        datasetCount: input.datasetCount,
        steps: input.steps,
        learningRate: input.learningRate,
        networkDim: input.networkDim,
        status: 'queued',
        progress: 0,
      })
      .returning();
    return mapLoraRow(inserted);
  } catch (error) {
    console.error('Failed to create LoRA record:', error);
    throw new Error('Failed to save LoRA training job.', { cause: error });
  }
}

export async function updateLoraModelRecord(
  id: string,
  patch: Partial<{
    status: LoraModelDTO['status'];
    progress: number;
    artifactUrl: string | null;
  }>
): Promise<LoraModelDTO | null> {
  try {
    const [updated] = await db
      .update(loraModels)
      .set(patch)
      .where(eq(loraModels.id, id))
      .returning();
    return updated ? mapLoraRow(updated) : null;
  } catch (error) {
    console.error('Failed to update LoRA record:', error);
    throw new Error('Failed to update LoRA training job.', { cause: error });
  }
}

export async function listLoraModelsForUid(uid: string): Promise<LoraModelDTO[]> {
  try {
    const rows = await db
      .select({ lora: loraModels })
      .from(loraModels)
      .innerJoin(users, eq(loraModels.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(loraModels.createdAt));
    return rows.map((r) => mapLoraRow(r.lora));
  } catch (error) {
    console.error('Failed to list LoRA models:', error);
    throw new Error('Failed to load custom LoRA models.', { cause: error });
  }
}

function mapRemixRow(row: typeof communityRemixes.$inferSelect): CommunityRemixDTO {
  return {
    id: row.id,
    title: row.title,
    authorName: row.authorName,
    modelId: row.modelId,
    category: row.category as ModelCategory,
    prompt: row.prompt,
    negativePrompt: row.negativePrompt,
    seed: row.seed,
    aspectRatio: row.aspectRatio as AspectRatio,
    cameraConfig: (row.cameraConfig as CameraMotionConfig | null) ?? null,
    mediaUrl: row.mediaUrl,
    comparisonUrl: row.comparisonUrl ?? null,
    remixCount: row.remixCount,
  };
}

export async function listCommunityRemixes(limit = 24): Promise<CommunityRemixDTO[]> {
  try {
    const rows = await db
      .select()
      .from(communityRemixes)
      .orderBy(desc(communityRemixes.createdAt))
      .limit(limit);
    return rows.map(mapRemixRow);
  } catch (error) {
    console.error('Failed to list community remixes:', error);
    throw new Error('Failed to load community gallery.', { cause: error });
  }
}

export async function createCommunityRemix(input: {
  authorUid: string;
  authorName: string;
  title: string;
  modelId: string;
  category: ModelCategory;
  prompt: string;
  negativePrompt: string;
  seed: number;
  aspectRatio: AspectRatio;
  cameraConfig: CameraMotionConfig | null;
  mediaUrl: string;
  comparisonUrl?: string | null;
}): Promise<CommunityRemixDTO> {
  try {
    const [inserted] = await db
      .insert(communityRemixes)
      .values({
        authorUid: input.authorUid,
        authorName: input.authorName,
        title: input.title,
        modelId: input.modelId,
        category: input.category,
        prompt: input.prompt,
        negativePrompt: input.negativePrompt,
        seed: input.seed,
        aspectRatio: input.aspectRatio,
        cameraConfig: input.cameraConfig as unknown as Record<string, unknown> | null,
        mediaUrl: input.mediaUrl,
        comparisonUrl: input.comparisonUrl ?? null,
        remixCount: 0,
      })
      .returning();
    return mapRemixRow(inserted);
  } catch (error) {
    console.error('Failed to publish community remix:', error);
    throw new Error('Failed to publish remix entry.', { cause: error });
  }
}

export async function incrementRemixCount(id: string): Promise<number | null> {
  try {
    const [updated] = await db
      .update(communityRemixes)
      .set({ remixCount: sql`${communityRemixes.remixCount} + 1` })
      .where(eq(communityRemixes.id, id))
      .returning({ remixCount: communityRemixes.remixCount });
    return updated ? updated.remixCount : null;
  } catch (error) {
    console.error('Failed to increment remix count:', error);
    throw new Error('Failed to update remix count.', { cause: error });
  }
}

export interface StudioKeyPublicDTO {
  id: number;
  label: string;
  keyPrefix: string;
  keyHint: string;
  webhookUrl: string | null;
  hasWebhook: boolean;
  totalCalls: number;
  lastUsedAt: string | null;
  rotatedAt: string;
}

export interface HybridEventDTO {
  id: string;
  eventType: string;
  endpoint: string;
  method: string;
  source: string;
  statusCode: number;
  latencyMs: number;
  payloadSummary: string;
  webhookStatus: string;
  createdAt: string;
}

function mapStudioKeyRow(row: typeof studioKeys.$inferSelect): StudioKeyPublicDTO {
  return {
    id: row.id,
    label: row.label,
    keyPrefix: row.keyPrefix,
    keyHint: row.keyHint,
    webhookUrl: row.webhookUrl ?? null,
    hasWebhook: Boolean(row.webhookUrl),
    totalCalls: row.totalCalls,
    lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
    rotatedAt: row.rotatedAt.toISOString(),
  };
}

function mapHybridEventRow(row: typeof hybridEvents.$inferSelect): HybridEventDTO {
  return {
    id: row.id,
    eventType: row.eventType,
    endpoint: row.endpoint,
    method: row.method,
    source: row.source,
    statusCode: row.statusCode,
    latencyMs: row.latencyMs,
    payloadSummary: row.payloadSummary,
    webhookStatus: row.webhookStatus,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getStudioKeyByUserId(userId: number): Promise<StudioKeyPublicDTO | null> {
  try {
    const [row] = await db.select().from(studioKeys).where(eq(studioKeys.userId, userId)).limit(1);
    return row ? mapStudioKeyRow(row) : null;
  } catch (error) {
    console.error('Failed to read studio key:', error);
    throw new Error('Nepodařilo se načíst osobní klíč.', { cause: error });
  }
}

export async function upsertStudioKey(input: {
  userId: number;
  label: string;
  keyPrefix: string;
  keyHint: string;
  keyHash: string;
  webhookSecretHash?: string | null;
}): Promise<StudioKeyPublicDTO> {
  try {
    const now = new Date();
    const [row] = await db
      .insert(studioKeys)
      .values({
        userId: input.userId,
        label: input.label,
        keyPrefix: input.keyPrefix,
        keyHint: input.keyHint,
        keyHash: input.keyHash,
        webhookSecretHash: input.webhookSecretHash ?? null,
        rotatedAt: now,
      })
      .onConflictDoUpdate({
        target: studioKeys.userId,
        set: {
          label: input.label,
          keyPrefix: input.keyPrefix,
          keyHint: input.keyHint,
          keyHash: input.keyHash,
          webhookSecretHash: input.webhookSecretHash ?? null,
          rotatedAt: now,
        },
      })
      .returning();
    return mapStudioKeyRow(row);
  } catch (error) {
    console.error('Failed to upsert studio key:', error);
    throw new Error('Nepodařilo se uložit osobní klíč.', { cause: error });
  }
}

export async function updateStudioWebhook(
  userId: number,
  webhookUrl: string | null
): Promise<StudioKeyPublicDTO | null> {
  try {
    const [row] = await db
      .update(studioKeys)
      .set({ webhookUrl })
      .where(eq(studioKeys.userId, userId))
      .returning();
    return row ? mapStudioKeyRow(row) : null;
  } catch (error) {
    console.error('Failed to update webhook URL:', error);
    throw new Error('Nepodařilo se uložit webhook URL.', { cause: error });
  }
}

export async function verifyStudioKeyHash(keyHash: string): Promise<{
  keyId: number;
  userId: number;
  uid: string;
  email: string;
  webhookUrl: string | null;
  keyHint: string;
} | null> {
  try {
    const [row] = await db
      .select({
        keyId: studioKeys.id,
        userId: studioKeys.userId,
        uid: users.uid,
        email: users.email,
        webhookUrl: studioKeys.webhookUrl,
        keyHint: studioKeys.keyHint,
      })
      .from(studioKeys)
      .innerJoin(users, eq(studioKeys.userId, users.id))
      .where(eq(studioKeys.keyHash, keyHash))
      .limit(1);
    if (!row) return null;
    await db
      .update(studioKeys)
      .set({
        totalCalls: sql`${studioKeys.totalCalls} + 1`,
        lastUsedAt: new Date(),
      })
      .where(eq(studioKeys.id, row.keyId));
    return row;
  } catch (error) {
    console.error('Failed verifying studio key hash:', error);
    return null;
  }
}

export async function recordHybridEvent(input: {
  userId?: number | null;
  eventType: string;
  endpoint: string;
  method: string;
  source: string;
  statusCode: number;
  latencyMs: number;
  payloadSummary: string;
  webhookStatus: string;
}): Promise<HybridEventDTO | null> {
  try {
    const [row] = await db
      .insert(hybridEvents)
      .values({
        userId: input.userId ?? null,
        eventType: input.eventType,
        endpoint: input.endpoint,
        method: input.method,
        source: input.source,
        statusCode: input.statusCode,
        latencyMs: input.latencyMs,
        payloadSummary: input.payloadSummary.slice(0, 240),
        webhookStatus: input.webhookStatus,
      })
      .returning();
    return row ? mapHybridEventRow(row) : null;
  } catch (error) {
    console.error('Failed recording hybrid event:', error);
    return null;
  }
}

export async function listHybridEventsForUser(
  uid: string,
  limit = 30
): Promise<HybridEventDTO[]> {
  try {
    const rows = await db
      .select({ ev: hybridEvents })
      .from(hybridEvents)
      .innerJoin(users, eq(hybridEvents.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(hybridEvents.createdAt))
      .limit(limit);
    return rows.map((r) => mapHybridEventRow(r.ev));
  } catch (error) {
    console.error('Failed listing hybrid events:', error);
    throw new Error('Nepodařilo se načíst historii serverových eventů.', { cause: error });
  }
}

function mapCustomEndpointRow(row: typeof customEndpoints.$inferSelect): CustomEndpointDTO {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    method: 'POST',
    targetType: row.targetType as CustomEndpointTargetType,
    modelId: row.modelId,
    promptTemplate: row.promptTemplate,
    defaultAspectRatio: row.defaultAspectRatio as AspectRatio,
    pipelineSteps: (row.pipelineSteps as PipelineStepConfig[] | null) ?? [],
    enabled: row.enabled,
    callCount: row.callCount,
    lastCalledAt: row.lastCalledAt ? row.lastCalledAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listCustomEndpointsForUser(userId: number): Promise<CustomEndpointDTO[]> {
  try {
    const rows = await db
      .select()
      .from(customEndpoints)
      .where(eq(customEndpoints.userId, userId))
      .orderBy(desc(customEndpoints.updatedAt));
    return rows.map(mapCustomEndpointRow);
  } catch (error) {
    console.error('Failed listing custom endpoints:', error);
    throw new Error('Nepodařilo se načíst vlastní endpointy.', { cause: error });
  }
}

export async function getCustomEndpointByIdForUser(
  userId: number,
  id: string
): Promise<CustomEndpointDTO | null> {
  try {
    const [row] = await db
      .select()
      .from(customEndpoints)
      .where(and(eq(customEndpoints.id, id), eq(customEndpoints.userId, userId)))
      .limit(1);
    return row ? mapCustomEndpointRow(row) : null;
  } catch (error) {
    console.error('Failed getting custom endpoint:', error);
    return null;
  }
}

export async function getCustomEndpointBySlugForUser(
  userId: number,
  slug: string
): Promise<CustomEndpointDTO | null> {
  try {
    const [row] = await db
      .select()
      .from(customEndpoints)
      .where(and(eq(customEndpoints.slug, slug), eq(customEndpoints.userId, userId)))
      .limit(1);
    return row ? mapCustomEndpointRow(row) : null;
  } catch (error) {
    console.error('Failed getting custom endpoint by slug:', error);
    return null;
  }
}

export async function createCustomEndpointRecord(input: {
  userId: number;
  slug: string;
  name: string;
  description: string;
  targetType: CustomEndpointTargetType;
  modelId: string;
  promptTemplate: string;
  defaultAspectRatio: AspectRatio;
  pipelineSteps?: PipelineStepConfig[];
}): Promise<CustomEndpointDTO> {
  try {
    const [row] = await db
      .insert(customEndpoints)
      .values({
        userId: input.userId,
        slug: input.slug,
        name: input.name,
        description: input.description,
        method: 'POST',
        targetType: input.targetType,
        modelId: input.modelId,
        promptTemplate: input.promptTemplate,
        defaultAspectRatio: input.defaultAspectRatio,
        pipelineSteps: input.pipelineSteps ?? [],
        enabled: true,
      })
      .returning();
    return mapCustomEndpointRow(row);
  } catch (error) {
    const pgCode =
      (error as { code?: string; cause?: { code?: string } })?.code ||
      (error as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '23505') {
      throw new Error('DUPLICATE_SLUG', { cause: error });
    }
    console.error('Failed creating custom endpoint:', error);
    throw new Error('Nepodařilo se uložit vlastní endpoint.', { cause: error });
  }
}

export async function updateCustomEndpointRecord(
  userId: number,
  id: string,
  patch: Partial<{
    name: string;
    description: string;
    targetType: CustomEndpointTargetType;
    modelId: string;
    promptTemplate: string;
    defaultAspectRatio: AspectRatio;
    pipelineSteps: PipelineStepConfig[];
    enabled: boolean;
  }>
): Promise<CustomEndpointDTO | null> {
  try {
    const [row] = await db
      .update(customEndpoints)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(customEndpoints.id, id), eq(customEndpoints.userId, userId)))
      .returning();
    return row ? mapCustomEndpointRow(row) : null;
  } catch (error) {
    console.error('Failed updating custom endpoint:', error);
    throw new Error('Nepodařilo se upravit vlastní endpoint.', { cause: error });
  }
}

export async function deleteCustomEndpointRecord(
  userId: number,
  id: string
): Promise<boolean> {
  try {
    const deleted = await db
      .delete(customEndpoints)
      .where(and(eq(customEndpoints.id, id), eq(customEndpoints.userId, userId)))
      .returning({ id: customEndpoints.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Failed deleting custom endpoint:', error);
    throw new Error('Nepodařilo se smazat vlastní endpoint.', { cause: error });
  }
}

export async function incrementCustomEndpointCalls(id: string): Promise<void> {
  try {
    await db
      .update(customEndpoints)
      .set({
        callCount: sql`${customEndpoints.callCount} + 1`,
        lastCalledAt: new Date(),
      })
      .where(eq(customEndpoints.id, id));
  } catch (error) {
    console.error('Failed incrementing custom endpoint calls:', error);
  }
}

function mapPipelineRunRow(row: typeof pipelineRuns.$inferSelect): PipelineRunDTO {
  return {
    id: row.id,
    name: row.name,
    inputPrompt: row.inputPrompt,
    status: row.status as PipelineRunDTO['status'],
    steps: (row.steps as PipelineStepResult[]) ?? [],
    totalLatencyMs: row.totalLatencyMs,
    webhookStatus: row.webhookStatus,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  };
}

export async function createPipelineRunRecord(input: {
  userId: number | null;
  name: string;
  inputPrompt: string;
  status: PipelineRunDTO['status'];
  steps: PipelineStepResult[];
  totalLatencyMs: number;
  webhookStatus?: string;
}): Promise<PipelineRunDTO | null> {
  try {
    const [row] = await db
      .insert(pipelineRuns)
      .values({
        userId: input.userId,
        name: input.name,
        inputPrompt: input.inputPrompt,
        status: input.status,
        steps: input.steps,
        totalLatencyMs: input.totalLatencyMs,
        webhookStatus: input.webhookStatus ?? 'none',
        completedAt: input.status === 'completed' || input.status === 'failed' ? new Date() : null,
      })
      .returning();
    return row ? mapPipelineRunRow(row) : null;
  } catch (error) {
    console.error('Failed saving pipeline run:', error);
    return null;
  }
}

export async function listPipelineRunsForUser(
  userId: number,
  limit = 20
): Promise<PipelineRunDTO[]> {
  try {
    const rows = await db
      .select()
      .from(pipelineRuns)
      .where(eq(pipelineRuns.userId, userId))
      .orderBy(desc(pipelineRuns.createdAt))
      .limit(limit);
    return rows.map(mapPipelineRunRow);
  } catch (error) {
    console.error('Failed listing pipeline runs:', error);
    throw new Error('Nepodařilo se načíst historii pipeline.', { cause: error });
  }
}

function mapDreaminaProjectRow(row: typeof dreaminaProjects.$inferSelect): DreaminaProjectDTO {
  return {
    id: row.id,
    title: row.title,
    aspectRatio: row.aspectRatio as AspectRatio,
    exportPreset: row.exportPreset as DreaminaExportPresetId,
    fps: row.fps,
    durationSec: row.durationSec,
    bpm: row.bpm,
    clips: (row.clips as unknown as DreaminaVideoClip[]) ?? [],
    audioTracks: (row.audioTracks as unknown as DreaminaAudioTrack[]) ?? [],
    captions: (row.captions as unknown as DreaminaCaptionItem[]) ?? [],
    motionStrokes: (row.motionStrokes as unknown as DreaminaMotionStroke[]) ?? [],
    avatarConfig:
      row.avatarConfig && Object.keys(row.avatarConfig).length > 0
        ? (row.avatarConfig as unknown as DreaminaAvatarConfig)
        : DEFAULT_AVATAR_CONFIG,
    thumbnailUrl: row.thumbnailUrl ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapDreaminaTemplateRow(row: typeof dreaminaTemplates.$inferSelect): DreaminaTemplateDTO {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    description: row.description,
    aspectRatio: row.aspectRatio as AspectRatio,
    exportPreset: row.exportPreset as DreaminaExportPresetId,
    bpm: row.bpm,
    durationSec: row.durationSec,
    thumbnailUrl: row.thumbnailUrl,
    clips: (row.clips as unknown as DreaminaVideoClip[]) ?? [],
    audioTracks: (row.audioTracks as unknown as DreaminaAudioTrack[]) ?? [],
    captions: (row.captions as unknown as DreaminaCaptionItem[]) ?? [],
    remixCount: row.remixCount,
    isOfficial: row.isOfficial,
    authorName: row.authorName,
  };
}

export async function listDreaminaTemplates(): Promise<DreaminaTemplateDTO[]> {
  try {
    for (const tpl of OFFICIAL_DREAMINA_TEMPLATES) {
      await db
        .insert(dreaminaTemplates)
        .values({
          slug: tpl.slug,
          title: tpl.title,
          category: tpl.category,
          description: tpl.description,
          aspectRatio: tpl.aspectRatio,
          exportPreset: tpl.exportPreset,
          bpm: tpl.bpm,
          durationSec: tpl.durationSec,
          thumbnailUrl: tpl.thumbnailUrl,
          clips: tpl.clips as unknown as Array<Record<string, unknown>>,
          audioTracks: tpl.audioTracks as unknown as Array<Record<string, unknown>>,
          captions: tpl.captions as unknown as Array<Record<string, unknown>>,
          remixCount: tpl.remixCount,
          isOfficial: tpl.isOfficial,
          authorName: tpl.authorName,
        })
        .onConflictDoNothing({ target: dreaminaTemplates.slug });
    }
    const rows = await db
      .select()
      .from(dreaminaTemplates)
      .orderBy(desc(dreaminaTemplates.remixCount));
    return rows.map(mapDreaminaTemplateRow);
  } catch (error) {
    console.error('Failed listing Dreamina templates:', error);
    return OFFICIAL_DREAMINA_TEMPLATES;
  }
}

export async function incrementDreaminaTemplateRemix(id: string): Promise<number | null> {
  try {
    const [row] = await db
      .update(dreaminaTemplates)
      .set({ remixCount: sql`${dreaminaTemplates.remixCount} + 1` })
      .where(eq(dreaminaTemplates.id, id))
      .returning({ remixCount: dreaminaTemplates.remixCount });
    return row ? row.remixCount : null;
  } catch (error) {
    console.error('Failed incrementing Dreamina template remix:', error);
    return null;
  }
}

export async function listDreaminaProjectsForUser(
  userId: number,
  limit = 30
): Promise<DreaminaProjectDTO[]> {
  try {
    const rows = await db
      .select()
      .from(dreaminaProjects)
      .where(eq(dreaminaProjects.userId, userId))
      .orderBy(desc(dreaminaProjects.updatedAt))
      .limit(limit);
    return rows.map(mapDreaminaProjectRow);
  } catch (error) {
    console.error('Failed listing Dreamina projects:', error);
    throw new Error('Nepodařilo se načíst projekty Dreamina Studia.', { cause: error });
  }
}

export async function createDreaminaProjectRecord(
  userId: number,
  input: {
    title: string;
    aspectRatio: AspectRatio;
    exportPreset: DreaminaExportPresetId;
    fps: number;
    durationSec: number;
    bpm: number;
    clips: DreaminaVideoClip[];
    audioTracks: DreaminaAudioTrack[];
    captions: DreaminaCaptionItem[];
    motionStrokes: DreaminaMotionStroke[];
    avatarConfig: DreaminaAvatarConfig;
    thumbnailUrl?: string | null;
  }
): Promise<DreaminaProjectDTO> {
  try {
    const [row] = await db
      .insert(dreaminaProjects)
      .values({
        userId,
        title: input.title,
        aspectRatio: input.aspectRatio,
        exportPreset: input.exportPreset,
        fps: input.fps,
        durationSec: input.durationSec,
        bpm: input.bpm,
        clips: input.clips as unknown as Array<Record<string, unknown>>,
        audioTracks: input.audioTracks as unknown as Array<Record<string, unknown>>,
        captions: input.captions as unknown as Array<Record<string, unknown>>,
        motionStrokes: input.motionStrokes as unknown as Array<Record<string, unknown>>,
        avatarConfig: input.avatarConfig as unknown as Record<string, unknown>,
        thumbnailUrl: input.thumbnailUrl ?? input.clips[0]?.mediaUrl ?? null,
      })
      .returning();
    return mapDreaminaProjectRow(row);
  } catch (error) {
    console.error('Failed creating Dreamina project:', error);
    throw new Error('Nepodařilo se uložit projekt Dreamina Studia.', { cause: error });
  }
}

export async function updateDreaminaProjectRecord(
  userId: number,
  id: string,
  patch: Partial<{
    title: string;
    aspectRatio: AspectRatio;
    exportPreset: DreaminaExportPresetId;
    fps: number;
    durationSec: number;
    bpm: number;
    clips: DreaminaVideoClip[];
    audioTracks: DreaminaAudioTrack[];
    captions: DreaminaCaptionItem[];
    motionStrokes: DreaminaMotionStroke[];
    avatarConfig: DreaminaAvatarConfig;
    thumbnailUrl: string | null;
  }>
): Promise<DreaminaProjectDTO | null> {
  try {
    const values: Partial<typeof dreaminaProjects.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (patch.title !== undefined) values.title = patch.title;
    if (patch.aspectRatio !== undefined) values.aspectRatio = patch.aspectRatio;
    if (patch.exportPreset !== undefined) values.exportPreset = patch.exportPreset;
    if (patch.fps !== undefined) values.fps = patch.fps;
    if (patch.durationSec !== undefined) values.durationSec = patch.durationSec;
    if (patch.bpm !== undefined) values.bpm = patch.bpm;
    if (patch.clips !== undefined) values.clips = patch.clips as unknown as Array<Record<string, unknown>>;
    if (patch.audioTracks !== undefined)
      values.audioTracks = patch.audioTracks as unknown as Array<Record<string, unknown>>;
    if (patch.captions !== undefined)
      values.captions = patch.captions as unknown as Array<Record<string, unknown>>;
    if (patch.motionStrokes !== undefined)
      values.motionStrokes = patch.motionStrokes as unknown as Array<Record<string, unknown>>;
    if (patch.avatarConfig !== undefined)
      values.avatarConfig = patch.avatarConfig as unknown as Record<string, unknown>;
    if (patch.thumbnailUrl !== undefined) values.thumbnailUrl = patch.thumbnailUrl;

    const [row] = await db
      .update(dreaminaProjects)
      .set(values)
      .where(and(eq(dreaminaProjects.id, id), eq(dreaminaProjects.userId, userId)))
      .returning();
    return row ? mapDreaminaProjectRow(row) : null;
  } catch (error) {
    console.error('Failed updating Dreamina project:', error);
    throw new Error('Nepodařilo se aktualizovat projekt.', { cause: error });
  }
}

export async function deleteDreaminaProjectRecord(
  userId: number,
  id: string
): Promise<boolean> {
  try {
    const deleted = await db
      .delete(dreaminaProjects)
      .where(and(eq(dreaminaProjects.id, id), eq(dreaminaProjects.userId, userId)))
      .returning({ id: dreaminaProjects.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Failed deleting Dreamina project:', error);
    throw new Error('Nepodařilo se smazat projekt.', { cause: error });
  }
}

function mapCustomAiToolRow(row: typeof customAiTools.$inferSelect): CustomAiToolDTO {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category,
    origin: row.origin as AiToolOrigin,
    license: row.license,
    endpointUrl: row.endpointUrl ?? null,
    modelRepo: row.modelRepo ?? null,
    tags: Array.isArray(row.tags) ? row.tags : [],
    runMode: row.runMode as CustomAiToolDTO['runMode'],
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listCustomAiToolsForUser(userId: number): Promise<CustomAiToolDTO[]> {
  try {
    const rows = await db
      .select()
      .from(customAiTools)
      .where(eq(customAiTools.userId, userId))
      .orderBy(desc(customAiTools.createdAt));
    return rows.map(mapCustomAiToolRow);
  } catch (error) {
    console.error('Failed listing custom AI tools:', error);
    throw new Error('Nepodařilo se načíst vlastní nástroje.', { cause: error });
  }
}

export async function createCustomAiToolRecord(
  userId: number,
  input: {
    name: string;
    description: string;
    category: string;
    origin: AiToolOrigin;
    license: string;
    endpointUrl?: string | null;
    modelRepo?: string | null;
    tags?: string[];
    runMode: CustomAiToolDTO['runMode'];
  }
): Promise<CustomAiToolDTO> {
  try {
    const [row] = await db
      .insert(customAiTools)
      .values({
        userId,
        name: input.name,
        description: input.description,
        category: input.category,
        origin: input.origin,
        license: input.license,
        endpointUrl: input.endpointUrl ?? null,
        modelRepo: input.modelRepo ?? null,
        tags: input.tags ?? [],
        runMode: input.runMode,
      })
      .returning();
    return mapCustomAiToolRow(row);
  } catch (error) {
    console.error('Failed creating custom AI tool:', error);
    throw new Error('Nepodařilo se uložit vlastní nástroj.', { cause: error });
  }
}

export async function deleteCustomAiToolRecord(
  userId: number,
  id: string
): Promise<boolean> {
  try {
    const deleted = await db
      .delete(customAiTools)
      .where(and(eq(customAiTools.id, id), eq(customAiTools.userId, userId)))
      .returning({ id: customAiTools.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Failed deleting custom AI tool:', error);
    throw new Error('Nepodařilo se smazat vlastní nástroj.', { cause: error });
  }
}

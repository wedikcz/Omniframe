import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Creator'),
  credits: integer('credits').notNull().default(250),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const generationJobs = pgTable('generation_jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  modelId: text('model_id').notNull(),
  mode: text('mode').notNull(),
  category: text('category').notNull(),
  status: text('status').notNull().default('queued'),
  progress: integer('progress').notNull().default(0),
  activeNode: text('active_node').notNull().default('Queued'),
  prompt: text('prompt').notNull(),
  negativePrompt: text('negative_prompt').notNull().default(''),
  seed: integer('seed').notNull().default(42),
  aspectRatio: text('aspect_ratio').notNull().default('16:9'),
  creditCost: integer('credit_cost').notNull().default(0),
  cameraConfig: jsonb('camera_config').$type<Record<string, unknown> | null>(),
  loraId: text('lora_id'),
  loraWeight: real('lora_weight').notNull().default(0.8),
  params: jsonb('params').$type<Record<string, unknown>>().notNull().default({}),
  outputUrl: text('output_url'),
  comparisonUrl: text('comparison_url'),
  previewNote: text('preview_note'),
  providerUsed: text('provider_used').notNull().default('simulator'),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
});

export const loraModels = pgTable('lora_models', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  triggerWord: text('trigger_word').notNull(),
  baseModel: text('base_model').notNull().default('flux-1-dev'),
  status: text('status').notNull().default('queued'),
  progress: integer('progress').notNull().default(0),
  datasetCount: integer('dataset_count').notNull().default(12),
  steps: integer('steps').notNull().default(1200),
  learningRate: real('learning_rate').notNull().default(0.0001),
  networkDim: integer('network_dim').notNull().default(16),
  artifactUrl: text('artifact_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const communityRemixes = pgTable('community_remixes', {
  id: uuid('id').defaultRandom().primaryKey(),
  authorUid: text('author_uid'),
  authorName: text('author_name').notNull().default('Studio Creator'),
  title: text('title').notNull(),
  modelId: text('model_id').notNull(),
  category: text('category').notNull(),
  prompt: text('prompt').notNull(),
  negativePrompt: text('negative_prompt').notNull().default(''),
  seed: integer('seed').notNull().default(1024),
  aspectRatio: text('aspect_ratio').notNull().default('16:9'),
  cameraConfig: jsonb('camera_config').$type<Record<string, unknown> | null>(),
  mediaUrl: text('media_url').notNull(),
  comparisonUrl: text('comparison_url'),
  remixCount: integer('remix_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const creditLedger = pgTable('credit_ledger', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  jobId: text('job_id'),
  delta: integer('delta').notNull(),
  reason: text('reason').notNull(),
  balanceAfter: integer('balance_after').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const studioKeys = pgTable('studio_keys', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  label: text('label').notNull().default('Hlavní osobní klíč'),
  keyPrefix: text('key_prefix').notNull(),
  keyHint: text('key_hint').notNull(),
  keyHash: text('key_hash').notNull().unique(),
  webhookUrl: text('webhook_url'),
  webhookSecretHash: text('webhook_secret_hash'),
  totalCalls: integer('total_calls').notNull().default(0),
  lastUsedAt: timestamp('last_used_at'),
  rotatedAt: timestamp('rotated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const hybridEvents = pgTable('hybrid_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  eventType: text('event_type').notNull(),
  endpoint: text('endpoint').notNull(),
  method: text('method').notNull().default('POST'),
  source: text('source').notNull().default('studio'),
  statusCode: integer('status_code').notNull().default(200),
  latencyMs: integer('latency_ms').notNull().default(0),
  payloadSummary: text('payload_summary').notNull().default(''),
  webhookStatus: text('webhook_status').notNull().default('none'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const customEndpoints = pgTable(
  'custom_endpoints',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    method: text('method').notNull().default('POST'),
    targetType: text('target_type').notNull().default('video'),
    modelId: text('model_id').notNull().default('own-seedance-2.5-pro'),
    promptTemplate: text('prompt_template').notNull().default('{{input}}'),
    defaultAspectRatio: text('default_aspect_ratio').notNull().default('16:9'),
    pipelineSteps: jsonb('pipeline_steps').$type<Array<{ kind: string; modelId: string }>>().default([]),
    enabled: boolean('enabled').notNull().default(true),
    callCount: integer('call_count').notNull().default(0),
    lastCalledAt: timestamp('last_called_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('custom_endpoints_user_slug_idx').on(table.userId, table.slug)]
);

export const pipelineRuns = pgTable('pipeline_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  name: text('name').notNull().default('Kompletní pipeline'),
  inputPrompt: text('input_prompt').notNull(),
  status: text('status').notNull().default('running'),
  steps: jsonb('steps')
    .$type<
      Array<{
        kind: string;
        modelId: string;
        status: string;
        latencyMs: number;
        outputSummary: string;
        outputUrl: string | null;
      }>
    >()
    .notNull()
    .default([]),
  totalLatencyMs: integer('total_latency_ms').notNull().default(0),
  webhookStatus: text('webhook_status').notNull().default('none'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
});

export const dreaminaProjects = pgTable('dreamina_projects', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull().default('Nový Dreamina projekt'),
  aspectRatio: text('aspect_ratio').notNull().default('9:16'),
  exportPreset: text('export_preset').notNull().default('tiktok_916'),
  fps: integer('fps').notNull().default(30),
  durationSec: real('duration_sec').notNull().default(12),
  bpm: integer('bpm').notNull().default(120),
  clips: jsonb('clips').$type<Array<Record<string, unknown>>>().notNull().default([]),
  audioTracks: jsonb('audio_tracks').$type<Array<Record<string, unknown>>>().notNull().default([]),
  captions: jsonb('captions').$type<Array<Record<string, unknown>>>().notNull().default([]),
  motionStrokes: jsonb('motion_strokes').$type<Array<Record<string, unknown>>>().notNull().default([]),
  avatarConfig: jsonb('avatar_config').$type<Record<string, unknown>>().notNull().default({}),
  thumbnailUrl: text('thumbnail_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const dreaminaTemplates = pgTable('dreamina_templates', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  category: text('category').notNull().default('Trendy'),
  description: text('description').notNull().default(''),
  aspectRatio: text('aspect_ratio').notNull().default('9:16'),
  exportPreset: text('export_preset').notNull().default('tiktok_916'),
  bpm: integer('bpm').notNull().default(120),
  durationSec: real('duration_sec').notNull().default(12),
  thumbnailUrl: text('thumbnail_url').notNull(),
  clips: jsonb('clips').$type<Array<Record<string, unknown>>>().notNull().default([]),
  audioTracks: jsonb('audio_tracks').$type<Array<Record<string, unknown>>>().notNull().default([]),
  captions: jsonb('captions').$type<Array<Record<string, unknown>>>().notNull().default([]),
  remixCount: integer('remix_count').notNull().default(0),
  isOfficial: boolean('is_official').notNull().default(true),
  authorName: text('author_name').notNull().default('OmniFrame Studio'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const customAiTools = pgTable('custom_ai_tools', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  category: text('category').notNull().default('open_weight'),
  origin: text('origin').notNull().default('custom'),
  license: text('license').notNull().default('Vlastní / Zdarma'),
  endpointUrl: text('endpoint_url'),
  modelRepo: text('model_repo'),
  tags: jsonb('tags').$type<string[]>().notNull().default([]),
  runMode: text('run_mode').notNull().default('custom_api'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many, one }) => ({
  generationJobs: many(generationJobs),
  loraModels: many(loraModels),
  creditLedger: many(creditLedger),
  studioKey: one(studioKeys, {
    fields: [users.id],
    references: [studioKeys.userId],
  }),
  hybridEvents: many(hybridEvents),
  customEndpoints: many(customEndpoints),
  pipelineRuns: many(pipelineRuns),
  dreaminaProjects: many(dreaminaProjects),
  customAiTools: many(customAiTools),
}));

export const customAiToolsRelations = relations(customAiTools, ({ one }) => ({
  user: one(users, {
    fields: [customAiTools.userId],
    references: [users.id],
  }),
}));

export const dreaminaProjectsRelations = relations(dreaminaProjects, ({ one }) => ({
  user: one(users, {
    fields: [dreaminaProjects.userId],
    references: [users.id],
  }),
}));

export const studioKeysRelations = relations(studioKeys, ({ one }) => ({
  user: one(users, {
    fields: [studioKeys.userId],
    references: [users.id],
  }),
}));

export const hybridEventsRelations = relations(hybridEvents, ({ one }) => ({
  user: one(users, {
    fields: [hybridEvents.userId],
    references: [users.id],
  }),
}));

export const customEndpointsRelations = relations(customEndpoints, ({ one }) => ({
  user: one(users, {
    fields: [customEndpoints.userId],
    references: [users.id],
  }),
}));

export const pipelineRunsRelations = relations(pipelineRuns, ({ one }) => ({
  user: one(users, {
    fields: [pipelineRuns.userId],
    references: [users.id],
  }),
}));

export const generationJobsRelations = relations(generationJobs, ({ one }) => ({
  user: one(users, {
    fields: [generationJobs.userId],
    references: [users.id],
  }),
}));

export const loraModelsRelations = relations(loraModels, ({ one }) => ({
  user: one(users, {
    fields: [loraModels.userId],
    references: [users.id],
  }),
}));

export const creditLedgerRelations = relations(creditLedger, ({ one }) => ({
  user: one(users, {
    fields: [creditLedger.userId],
    references: [users.id],
  }),
}));

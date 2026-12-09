import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOmniEnginePayload,
  calculateMasteringSurcharge,
  calculateSceneCreditCost,
  calculateTotalCredits,
  commitHeldCredits,
  computeMusicGainDb,
  createDefaultDawConfig,
  createDefaultProductionAssets,
  createInitialDemoStoryboard,
  createInitialWallet,
  evaluateVisionCriticPass,
  extractMentionedAssets,
  holdCreditsForAmount,
  hydrateStoryboardScenes,
  normalizeAssetTag,
  releaseHeldCredits,
  synthesizeStoryboardFallback,
  topUpCredits,
} from './studioLogic';
import {
  buildGradioQueueUrls,
  extractGradioVideoUrl,
  isPrivateOrReservedIp,
  normalizeGradioSpaceOrigin,
  parseGradioSseOutput,
  validateColabTunnelUrl,
} from './engineAdapters';
import {
  DEFAULT_TIES_PRESETS,
  OMNI_PYTORCH_STATE_LAYERS,
  buildSafeTensorsBinary,
  computeRouterWeights,
  computeTiesMergeStats,
  inspectOmniTensorShapes,
  parseSafeTensorsHeader,
  runRealTiesMergeModelExport,
} from './omniModelLogic';

test('calculateSceneCreditCost and 4K/60fps Cinema Mastering surcharge math', () => {
  assert.equal(calculateSceneCreditCost('wan-2.2-14b', 4), 16);
  assert.equal(calculateSceneCreditCost('ltx-2.5', 5), 10);
  assert.equal(calculateSceneCreditCost('minimax-h3', 4), 20);

  const demo = hydrateStoryboardScenes(createInitialDemoStoryboard());
  // 17s total -> 62 base credits; 4K/60fps mastering adds 17 * 2 = 34 credits
  assert.equal(calculateTotalCredits(demo, 'standard_1080p_24fps'), 62);
  assert.equal(calculateMasteringSurcharge(demo, 'cinema_4k_60fps'), 34);
  assert.equal(calculateTotalCredits(demo, 'cinema_4k_60fps'), 96);
});

test('Production Bible @mention asset extraction injects into OmniEngine payload without ComfyUI', () => {
  const assets = createDefaultProductionAssets();
  assert.equal(normalizeAssetTag('Captain!'), '@Captain');

  const demo = hydrateStoryboardScenes(createInitialDemoStoryboard());
  const sceneWithCaptain = demo[2]; // references @Captain
  const matched = extractMentionedAssets(sceneWithCaptain.visualPrompt, assets);
  assert.equal(matched.length, 1);
  assert.equal(matched[0].tag, '@Captain');

  const payload = buildOmniEnginePayload({
    scene: {
      ...sceneWithCaptain,
      initImageDataUrl: 'data:image/png;base64,AAA=',
    },
    aspectRatio: '16:9',
    targetFps: 24,
    assets,
    daw: createDefaultDawConfig(),
    masteringTier: 'cinema_4k_60fps',
    qualityGuard: true,
  });

  assert.equal(payload.model_id, 'ltx-2.5');
  assert.equal(payload.init_image, 'data:image/png;base64,AAA=');
  assert.equal(payload.reference_images.length, 1);
  assert.equal(payload.reference_images[0].tag, '@Captain');
  assert.equal(payload.camera_rig.shotType, 'Close-up');
  assert.equal(payload.camera_rig.filmLut, 'Kodak 2383');
  assert.equal(payload.mastering.resolution, '4K');
  assert.equal(payload.mastering.fps, 60);
  assert.equal(payload.audio_config.lip_sync, true);
  assert.equal('workflow' in (payload as unknown as Record<string, unknown>), false);
});

test('4-Track DAW auto-ducking reduces music bed gain during voiceover', () => {
  assert.equal(computeMusicGainDb(true, true), -18);
  assert.equal(computeMusicGainDb(false, true), 0);
  assert.equal(computeMusicGainDb(true, false), 0);
});

test('Vision Critic self-healing triggers 1 automatic retry then passes', () => {
  const demo = hydrateStoryboardScenes(createInitialDemoStoryboard());
  const firstPass = evaluateVisionCriticPass({
    scene: demo[0],
    attempt: 1,
    forceDefectOnFirstAttempt: true,
  });
  assert.equal(firstPass.passed, false);
  assert.match(firstPass.correctedPrompt, /Vision Critic Fix/);

  const secondPass = evaluateVisionCriticPass({
    scene: { ...demo[0], visualPrompt: firstPass.correctedPrompt },
    attempt: 2,
    forceDefectOnFirstAttempt: true,
  });
  assert.equal(secondPass.passed, true);
});

test('atomic credit lifecycle: hold -> commit and hold -> release on failure', () => {
  let wallet = createInitialWallet(120);
  wallet = holdCreditsForAmount(wallet, 50, 'hold:batch-1', 'Hold batch');
  assert.equal(wallet.creditBalance, 70);
  assert.equal(wallet.heldCredits, 50);

  wallet = commitHeldCredits(wallet, 30, 'commit:s1', 'Commit s1');
  assert.equal(wallet.heldCredits, 20);
  assert.equal(wallet.committedCredits, 30);

  wallet = releaseHeldCredits(wallet, 20, 'release:s2', 'Refund s2');
  assert.equal(wallet.creditBalance, 90);
  assert.equal(wallet.heldCredits, 0);

  wallet = topUpCredits(wallet, 100, 'topup:1', 'Top up');
  assert.equal(wallet.creditBalance, 190);
});

test('fallback storyboard synthesis preserves @mentions and 3D camera rig fields', () => {
  const assets = createDefaultProductionAssets();
  const sb = synthesizeStoryboardFallback(
    'Night pursuit with @Captain piloting @Hydrofoil through mist',
    '16:9',
    24,
    assets
  );
  assert.equal(sb.scenes.length, 4);
  assert.ok(sb.scenes[0].visualPrompt.includes('@Captain'));
  assert.ok(sb.scenes[0].shotType);
  assert.ok(sb.scenes[0].cameraMovement);
  assert.ok(sb.scenes[0].filmLut);
});

test('Gradio Space URL normalization and SSRF protection for Colab tunnels', () => {
  assert.equal(
    normalizeGradioSpaceOrigin('https://huggingface.co/spaces/Lightricks/ltx-video-distilled'),
    'https://lightricks-ltx-video-distilled.hf.space'
  );
  assert.equal(
    normalizeGradioSpaceOrigin('Wan_AI/Wan2.2_Space'),
    'https://wan-ai-wan2-2-space.hf.space'
  );
  assert.throws(() => normalizeGradioSpaceOrigin('http://127.0.0.1:7860'));
  assert.throws(() => normalizeGradioSpaceOrigin('https://169.254.169.254/latest'));

  assert.equal(
    validateColabTunnelUrl('https://cool-fjord-test.trycloudflare.com/'),
    'https://cool-fjord-test.trycloudflare.com'
  );
  assert.equal(
    validateColabTunnelUrl('https://99a1.ngrok-free.app'),
    'https://99a1.ngrok-free.app'
  );
  assert.throws(() => validateColabTunnelUrl('http://localhost:8000'));
  assert.throws(() => validateColabTunnelUrl('https://169.254.169.254'));
  assert.throws(() => validateColabTunnelUrl('https://internal.corp.local'));

  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:10.0.0.5'), true);
  assert.equal(isPrivateOrReservedIp('104.21.44.10'), false);
});

test('Gradio queue URL builder and SSE output parsing', () => {
  const urls = buildGradioQueueUrls('https://lightricks-ltx-video-distilled.hf.space', '/predict');
  assert.equal(
    urls.primaryCallUrl,
    'https://lightricks-ltx-video-distilled.hf.space/gradio_api/call/predict'
  );
  assert.equal(
    urls.legacyCallUrl,
    'https://lightricks-ltx-video-distilled.hf.space/call/predict'
  );

  const okSse = parseGradioSseOutput('event: generating\ndata: null\n\nevent: complete\ndata: [{"url":"https://lightricks-ltx-video-distilled.hf.space/file=out.mp4"}]\n\n');
  assert.equal(okSse.status, 'complete');
  assert.ok(Array.isArray(okSse.data));

  const errSse = parseGradioSseOutput('event: error\ndata: ZeroGPU quota exhausted\n\n');
  assert.equal(errSse.status, 'error');
  assert.equal(errSse.errorMessage, 'ZeroGPU quota exhausted');

  assert.equal(
    extractGradioVideoUrl([{ url: 'https://lightricks-ltx-video-distilled.hf.space/file=clip.mp4' }]),
    'https://lightricks-ltx-video-distilled.hf.space/file=clip.mp4'
  );
  assert.equal(
    extractGradioVideoUrl([{ video: { url: 'https://demo.hf.space/file=out.mp4' } }]),
    'https://demo.hf.space/file=out.mp4'
  );
  assert.equal(extractGradioVideoUrl([{ url: 'http://127.0.0.1/bad.mp4' }]), null);
});

test('OmniExpertRouter softmax weights sum to 1.0 and respond to domain cues + timestep', () => {
  const highNoisePhysics = computeRouterWeights(
    'Stormy ocean physics with FPV drone camera tracking',
    900
  );
  assert.ok(Math.abs(highNoisePhysics.weightSum - 1.0) < 1e-4);
  assert.equal(highNoisePhysics.dominantExpert, 'wan_2_2');

  const lowNoiseDetail = computeRouterWeights(
    'Crisp macro dialogue with neon cyberpunk voiceover lip-sync',
    120
  );
  assert.ok(Math.abs(lowNoiseDetail.weightSum - 1.0) < 1e-4);
  assert.equal(lowNoiseDetail.dominantExpert, 'ltx_2_5');
});

test('TIES-Merging math and SafeTensors binary serializer produce spec-compliant header', () => {
  const stats = computeTiesMergeStats([0.4, 0.3, 0.2, 0.1], 0.7);
  assert.equal(stats.trimmedParamPercent, 30);
  assert.equal(
    Number(stats.normalizedAlphas.reduce((a, b) => a + b, 0).toFixed(3)),
    1
  );

  const built = buildSafeTensorsBinary(
    [
      {
        name: 'router.net.6.weight',
        shape: [4, 2],
        values: new Float32Array([0.1, 0.2, -0.3, 0.4, 0.5, -0.1, 0.2, 0.3]),
      },
    ],
    { architecture: 'OmniVideoGenModel' }
  );
  assert.equal(built.tensorCount, 1);
  assert.equal(built.totalParameters, 8);

  const view = new DataView(built.bytes.buffer);
  const headerLen = Number(view.getBigUint64(0, true));
  assert.equal(headerLen % 8, 0);
  const headerJson = JSON.parse(
    new TextDecoder().decode(built.bytes.slice(8, 8 + headerLen)).trim()
  ) as Record<string, unknown>;
  assert.ok(headerJson['router.net.6.weight']);
  assert.equal(built.bytes.byteLength, 8 + headerLen + 8 * 4);
});

test('inspectOmniTensorShapes computes exact PyTorch shapes and handles partial VRAM expert sets', () => {
  const full = inspectOmniTensorShapes({
    batchSize: 1,
    frames: 4,
    height: 32,
    width: 32,
  });
  assert.equal(full.activeExpertCount, 4);
  assert.equal(full.sequenceLength, 4096);
  const wanAdapter = full.stages.find((s) => s.id === 'adapter-wan_2_2');
  const ltxAdapter = full.stages.find((s) => s.id === 'adapter-ltx_2_5');
  assert.deepEqual(wanAdapter?.inputShape, [1, 16, 4, 32, 32]);
  assert.deepEqual(wanAdapter?.outputShape, [1, 64, 4, 32, 32]);
  assert.deepEqual(ltxAdapter?.inputShape, [1, 128, 4, 32, 32]);

  const partial = inspectOmniTensorShapes({
    batchSize: 2,
    frames: 4,
    height: 16,
    width: 16,
    activeExperts: ['wan_2_2', 'ltx_2_5'],
  });
  assert.equal(partial.activeExpertCount, 2);
  assert.equal(partial.sequenceLength, 1024);
  assert.equal(DEFAULT_TIES_PRESETS.length, 4);
});

test('runRealTiesMergeModelExport merges all 76 PyTorch layers and all 4 open models into SafeTensors', () => {
  assert.equal(OMNI_PYTORCH_STATE_LAYERS.length, 76);

  const res = runRealTiesMergeModelExport({
    alphas: [0.4, 0.3, 0.2, 0.1],
    density: 0.7,
  });

  assert.equal(res.tiesAudit.allOpenModelsUsed, true);
  assert.equal(res.tiesAudit.allLayersCovered, true);
  assert.equal(res.tiesAudit.coveredPyTorchLayers, 76);
  assert.ok(res.tiesAudit.totalDeltaL2 > 0);
  assert.equal(res.tiesAudit.perExpert.length, 4);
  for (const exp of res.tiesAudit.perExpert) {
    assert.equal(exp.active, true);
    assert.ok(exp.adapterDeltaL2 > 0);
  }
  assert.equal(res.tiesAudit.allLayers.length, 76);

  const parsed = parseSafeTensorsHeader(res.bytes);
  assert.equal(parsed.tensors.length, res.tensorCount);
  assert.equal(parsed.metadata.architecture, 'OmniVideoGenModel');
  assert.equal(parsed.metadata.pytorch_layer_count, '76');
  const wanW = parsed.tensors.find((t) => t.name === 'adapters.wan_2_2.proj.0.weight');
  const ltxW = parsed.tensors.find((t) => t.name === 'adapters.ltx_2_5.proj.0.weight');
  const hunW = parsed.tensors.find((t) => t.name === 'adapters.hunyuan_video.proj.0.weight');
  const mochiW = parsed.tensors.find((t) => t.name === 'adapters.mochi_cogvideo.proj.0.weight');
  assert.deepEqual(wanW?.shape, [64, 16, 1, 1, 1]);
  assert.deepEqual(ltxW?.shape, [64, 128, 1, 1, 1]);
  assert.deepEqual(hunW?.shape, [64, 16, 1, 1, 1]);
  assert.deepEqual(mochiW?.shape, [64, 12, 1, 1, 1]);
});

test('runRealTiesMergeModelExport detects excluded open model when alpha is 0 and respects density trimming', () => {
  const excluded = runRealTiesMergeModelExport({
    alphas: [0.5, 0.5, 0.0, 0.2],
    density: 0.35,
  });
  assert.equal(excluded.tiesAudit.allOpenModelsUsed, false);
  const hunyuan = excluded.tiesAudit.perExpert.find((e) => e.id === 'hunyuan_video');
  assert.equal(hunyuan?.active, false);
  assert.equal(hunyuan?.sharePct, 0);
});


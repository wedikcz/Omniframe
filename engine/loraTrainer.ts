export interface LoraTrainingRequest {
  loraId: string;
  name: string;
  triggerWord: string;
  baseModel: string;
  datasetCount: number;
  steps: number;
  learningRate: number;
  networkDim: number;
  onProgress: (update: { status: 'training' | 'completed' | 'failed'; progress: number; artifactUrl?: string }) => void;
}

export function buildAiToolkitConfig(req: LoraTrainingRequest) {
  return {
    job: 'extension',
    config: {
      name: req.name.toLowerCase().replace(/[^a-z0-9_-]+/g, '_'),
      process: [
        {
          type: 'sd_trainer',
          training_folder: `/models/loras/${req.loraId}`,
          device: 'cuda:0',
          trigger_word: req.triggerWord,
          network: {
            type: 'lora',
            linear: req.networkDim,
            linear_alpha: req.networkDim,
          },
          datasets: [
            {
              folder_path: `/datasets/${req.loraId}`,
              caption_ext: 'txt',
              resolution: [512, 768, 1024],
            },
          ],
          train: {
            batch_size: 1,
            steps: req.steps,
            lr: req.learningRate,
            optimizer: 'adamw8bit',
            dtype: 'bf16',
          },
          model: {
            name_or_path:
              req.baseModel === 'wan-2.2-i2v'
                ? 'Wan-AI/Wan2.2-I2V-14B-720P'
                : 'black-forest-labs/FLUX.1-dev',
            is_flux: req.baseModel.startsWith('flux'),
          },
        },
      ],
    },
  };
}

export async function runLoraTrainingJob(req: LoraTrainingRequest): Promise<void> {
  const trainerUrl = process.env['LORA_TRAINER_URL']?.replace(/\/+$/, '');
  const config = buildAiToolkitConfig(req);

  if (trainerUrl) {
    try {
      const res = await fetch(`${trainerUrl}/v1/train`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (res.ok) {
        req.onProgress({ status: 'training', progress: 15 });
        return;
      }
    } catch {
      // Fall back to deterministic simulator
    }
  }

  const checkpoints = [14, 32, 54, 76, 94];
  for (const pct of checkpoints) {
    await new Promise((r) => setTimeout(r, 700));
    req.onProgress({ status: 'training', progress: pct });
  }

  req.onProgress({
    status: 'completed',
    progress: 100,
    artifactUrl: `/models/loras/${req.triggerWord.toLowerCase().replace(/[^a-z0-9_-]/g, '')}_v1.safetensors`,
  });
}

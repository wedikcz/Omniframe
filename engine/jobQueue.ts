import { EventEmitter } from 'node:events';

export interface QueueJobEvent {
  jobId: string;
  userUid: string | null;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  activeNode: string;
  outputUrl?: string | null;
  comparisonUrl?: string | null;
  previewNote?: string | null;
  providerUsed?: 'comfyui' | 'lmstudio' | 'external_api' | 'simulator';
  errorMessage?: string | null;
  creditsBalance?: number;
}

class StudioJobQueue {
  private readonly emitter = new EventEmitter();
  private readonly counts = {
    queued: 0,
    processing: 0,
    completed: 0,
    failed: 0,
  };
  private readonly driver: 'redis' | 'memory';

  constructor() {
    this.emitter.setMaxListeners(100);
    this.driver = process.env['REDIS_URL'] ? 'redis' : 'memory';
  }

  getStats() {
    return {
      ...this.counts,
      driver: this.driver,
    };
  }

  subscribe(listener: (event: QueueJobEvent) => void): () => void {
    this.emitter.on('job', listener);
    return () => {
      this.emitter.off('job', listener);
    };
  }

  publish(event: QueueJobEvent): void {
    this.emitter.emit('job', event);
  }

  enqueue<T>(
    jobId: string,
    userUid: string | null,
    runner: () => Promise<T>,
    options?: {
      maxRetries?: number;
      onFinalError?: (err: Error) => Promise<void> | void;
    }
  ): void {
    const maxRetries = options?.maxRetries ?? 1;
    this.counts.queued += 1;
    this.publish({
      jobId,
      userUid,
      status: 'queued',
      progress: 0,
      activeNode: 'Queued',
    });

    const executeAttempt = async (attempt: number): Promise<void> => {
      if (attempt === 0) {
        this.counts.queued = Math.max(0, this.counts.queued - 1);
        this.counts.processing += 1;
      }
      try {
        await runner();
        this.counts.processing = Math.max(0, this.counts.processing - 1);
        this.counts.completed += 1;
      } catch (err) {
        if (attempt < maxRetries) {
          this.publish({
            jobId,
            userUid,
            status: 'processing',
            progress: 5,
            activeNode: `Retrying (${attempt + 1}/${maxRetries})`,
          });
          await new Promise((r) => setTimeout(r, 500));
          return executeAttempt(attempt + 1);
        }
        this.counts.processing = Math.max(0, this.counts.processing - 1);
        this.counts.failed += 1;
        const safeErr = err instanceof Error ? err : new Error('Job execution failed');
        if (options?.onFinalError) {
          await options.onFinalError(safeErr);
        }
        this.publish({
          jobId,
          userUid,
          status: 'failed',
          progress: 0,
          activeNode: 'Failed',
          errorMessage: safeErr.message,
        });
      }
    };

    queueMicrotask(() => {
      void executeAttempt(0);
    });
  }
}

export const jobQueue = new StudioJobQueue();

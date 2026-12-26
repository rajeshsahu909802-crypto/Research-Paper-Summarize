import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { runPaperProcessingPipeline } from './processPaperJob.js';

let bullQueue = null;
let bullWorker = null;
let activeQueueMode = 'local-in-process';
const activeInMemoryJobs = new Set();

export async function initializeQueue() {
  if (!env.redisUrl) {
    activeQueueMode = 'local-in-process';
    logger.info('REDIS_URL not configured; using local in-process async queue for development');
    return activeQueueMode;
  }

  try {
    const [{ Queue, Worker }, { default: IORedis }] = await Promise.all([
      import('bullmq'),
      import('ioredis'),
    ]);

    const connection = new IORedis(env.redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    });

    bullQueue = new Queue('paper-processing', {
      connection,
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: 'exponential', delay: 3000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });

    bullWorker = new Worker(
      'paper-processing',
      async (job) => {
        await runPaperProcessingPipeline(job.data);
      },
      { connection, concurrency: 2 }
    );

    bullWorker.on('failed', (job, err) => {
      logger.error('BullMQ job failed', { jobId: job?.id, message: err.message });
    });

    activeQueueMode = 'bullmq-redis';
    logger.info('BullMQ + Redis background queue initialized');
    return activeQueueMode;
  } catch (err) {
    activeQueueMode = 'local-in-process';
    logger.warn('Failed to connect BullMQ/Redis; falling back to local in-process async queue', {
      message: err.message,
    });
    return activeQueueMode;
  }
}

export function getQueueMode() {
  return activeQueueMode;
}

/**
 * Enqueues a paper for asynchronous processing while preventing duplicate active jobs.
 */
export async function enqueuePaperProcessing({ paperId, userId, forceRegenerate = false }) {
  const jobId = `paper-${paperId}${forceRegenerate ? `-regen-${Date.now()}` : ''}`;

  if (bullQueue && activeQueueMode === 'bullmq-redis') {
    const existing = await bullQueue.getJob(jobId);
    if (existing) {
      const state = await existing.getState();
      if (['waiting', 'active', 'delayed'].includes(state)) {
        return { jobId: existing.id, alreadyQueued: true, mode: activeQueueMode };
      }
    }
    const job = await bullQueue.add(
      'process-paper',
      { paperId: String(paperId), userId: String(userId), forceRegenerate },
      { jobId }
    );
    return { jobId: String(job.id), alreadyQueued: false, mode: activeQueueMode };
  }

  // Local in-process async fallback (non-blocking)
  const key = String(paperId);
  if (activeInMemoryJobs.has(key)) {
    return { jobId: `local-${key}`, alreadyQueued: true, mode: activeQueueMode };
  }

  activeInMemoryJobs.add(key);
  setImmediate(async () => {
    try {
      await runPaperProcessingPipeline({
        paperId: String(paperId),
        userId: String(userId),
        forceRegenerate,
      });
    } finally {
      activeInMemoryJobs.delete(key);
    }
  });

  return { jobId: `local-${key}-${Date.now()}`, alreadyQueued: false, mode: activeQueueMode };
}

import { describe, expect, it, vi } from 'vitest';
import { createAnalysisQueue } from '../../src/jobs/analysisQueue.js';
import { silentLogger } from '../helpers/silentLogger.js';

describe('analysis queue', () => {
  it('runs every enqueued job and becomes idle afterwards', async () => {
    const processed: string[] = [];
    const queue = createAnalysisQueue({
      runJob: async (feedbackId) => {
        processed.push(feedbackId);
      },
      concurrency: 2,
      logger: silentLogger,
    });

    queue.enqueue('a');
    queue.enqueue('b');
    queue.enqueue('c');
    await queue.whenIdle();

    expect(processed.sort()).toEqual(['a', 'b', 'c']);
  });

  it('does not run jobs inside enqueue, so the caller is never blocked', () => {
    const runJob = vi.fn(async () => {});
    const queue = createAnalysisQueue({ runJob, concurrency: 1, logger: silentLogger });

    queue.enqueue('a');

    expect(runJob).not.toHaveBeenCalled();
  });

  it('never runs more jobs at once than the concurrency limit', async () => {
    let running = 0;
    let mostAtOnce = 0;
    const queue = createAnalysisQueue({
      runJob: async () => {
        running += 1;
        mostAtOnce = Math.max(mostAtOnce, running);
        await new Promise((resolve) => setTimeout(resolve, 5));
        running -= 1;
      },
      concurrency: 2,
      logger: silentLogger,
    });

    ['a', 'b', 'c', 'd', 'e'].forEach(queue.enqueue);
    await queue.whenIdle();

    expect(mostAtOnce).toBe(2);
  });

  it('keeps going after a job fails, and logs the failure', async () => {
    const processed: string[] = [];
    const logger = { ...silentLogger, error: vi.fn() };
    const queue = createAnalysisQueue({
      runJob: async (feedbackId) => {
        if (feedbackId === 'broken') {
          throw new Error('database is locked');
        }
        processed.push(feedbackId);
      },
      concurrency: 1,
      logger,
    });

    queue.enqueue('broken');
    queue.enqueue('fine');
    await queue.whenIdle();

    expect(processed).toEqual(['fine']);
    expect(logger.error).toHaveBeenCalledOnce();
  });

  it('is idle straight away when nothing was enqueued', async () => {
    const queue = createAnalysisQueue({
      runJob: async () => {},
      concurrency: 1,
      logger: silentLogger,
    });

    await expect(queue.whenIdle()).resolves.toBeUndefined();
  });
});

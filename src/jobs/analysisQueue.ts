import type { AnalysisQueue, AnalysisQueueOptions } from '../types/jobs.js';

// In-process queue: jobs live in memory, so a restart loses the queue but not the work,
// because resumePendingAnalyses requeues everything the database still shows as unfinished.
export const createAnalysisQueue = ({
  runJob,
  concurrency,
  logger,
}: AnalysisQueueOptions): AnalysisQueue => {
  const waiting: string[] = [];
  let runningCount = 0;
  let idleListeners: (() => void)[] = [];

  const isIdle = (): boolean => runningCount === 0 && waiting.length === 0;

  const notifyIfIdle = (): void => {
    if (isIdle()) {
      idleListeners.forEach((notify) => notify());
      idleListeners = [];
    }
  };

  const run = async (feedbackId: string): Promise<void> => {
    runningCount += 1;
    try {
      await runJob(feedbackId);
    } catch (error) {
      logger.error({ err: error, feedbackId }, 'Analysis job crashed');
    } finally {
      runningCount -= 1;
      startWaitingJobs();
      notifyIfIdle();
    }
  };

  const startWaitingJobs = (): void => {
    while (runningCount < concurrency) {
      const feedbackId = waiting.shift();
      if (feedbackId === undefined) {
        return;
      }
      void run(feedbackId);
    }
  };

  return {
    enqueue: (feedbackId) => {
      waiting.push(feedbackId);
      setImmediate(startWaitingJobs);
    },
    whenIdle: () =>
      isIdle() ? Promise.resolve() : new Promise((resolve) => idleListeners.push(resolve)),
  };
};

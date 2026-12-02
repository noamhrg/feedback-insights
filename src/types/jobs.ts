import type { AnalyzeFeedback } from './analysis.js';
import type { Database } from './database.js';
import type { Logger } from './logger.js';

export type RunAnalysisJob = (feedbackId: string) => Promise<void>;

export type AnalysisQueue = {
  enqueue: (feedbackId: string) => void;
  whenIdle: () => Promise<void>;
};

export type AnalysisQueueOptions = {
  runJob: RunAnalysisJob;
  concurrency: number;
  logger: Logger;
};

export type AnalysisRunnerDependencies = {
  database: Database;
  analyzeFeedback: AnalyzeFeedback;
  logger: Logger;
};

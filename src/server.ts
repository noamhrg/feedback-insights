import Anthropic from '@anthropic-ai/sdk';
import { pino } from 'pino';
import { createClaudeFeedbackAnalyzer } from './ai/claudeFeedbackAnalyzer.js';
import { loadConfig } from './config.js';
import { openDatabase } from './db/openDatabase.js';
import { createHttpServer } from './http/createHttpServer.js';
import { createAnalysisQueue } from './jobs/analysisQueue.js';
import { createAnalysisRunner } from './jobs/analysisRunner.js';
import { resumePendingAnalyses } from './jobs/resumePendingAnalyses.js';

// Analyses still running after this are abandoned; they stay ANALYZING in the database and
// resumePendingAnalyses picks them up on the next start.
const SHUTDOWN_GRACE_PERIOD_MS = 10_000;

const waitAtMost = (milliseconds: number, work: Promise<void>): Promise<void> =>
  Promise.race([work, new Promise<void>((resolve) => setTimeout(resolve, milliseconds))]);

const start = async (): Promise<void> => {
  const config = loadConfig();
  const logger = pino();
  const database = openDatabase(config.databasePath);

  const analyzeFeedback = createClaudeFeedbackAnalyzer({
    client: new Anthropic({ apiKey: config.anthropicApiKey }),
    model: config.anthropicModel,
  });
  const runJob = createAnalysisRunner({ database, analyzeFeedback, logger });
  const queue = createAnalysisQueue({ runJob, concurrency: config.analysisConcurrency, logger });
  const server = createHttpServer({
    database,
    queue,
    maxContentLength: config.maxContentLength,
    loggerInstance: logger,
  });

  const shutDown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'Shutting down');
    await server.close();
    await waitAtMost(SHUTDOWN_GRACE_PERIOD_MS, queue.whenIdle());
    database.close();
    process.exit(0);
  };
  process.once('SIGINT', (signal) => void shutDown(signal));
  process.once('SIGTERM', (signal) => void shutDown(signal));

  const resumedCount = resumePendingAnalyses(database, queue);
  logger.info({ resumedCount }, 'Resumed pending analyses');
  await server.listen({ port: config.port });
};

start().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});

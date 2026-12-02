import { ANALYSIS_FAILURE_MESSAGES } from '../constants/analysisMessages.js';
import * as feedbackStore from '../db/feedbackStore.js';
import { AnalysisFailedError } from '../errors/analysisErrors.js';
import { parseAnalysisResult } from '../schemas/analysisResultSchema.js';
import type { Feedback } from '../types/feedback.js';
import type { AnalysisRunnerDependencies, RunAnalysisJob } from '../types/jobs.js';

// Only AnalysisFailedError carries a message written for clients. Anything else (a database
// error, a bug) could reveal internals, so clients get a generic message and the log the detail.
const clientSafeMessageOf = (error: unknown): string =>
  error instanceof AnalysisFailedError ? error.message : ANALYSIS_FAILURE_MESSAGES.unexpected;

export const createAnalysisRunner = ({
  database,
  analyzeFeedback,
  logger,
}: AnalysisRunnerDependencies): RunAnalysisJob => {
  const saveResponse = (id: string, rawResponse: string): void => {
    const parsed = parseAnalysisResult(rawResponse);
    if (!parsed.ok) {
      feedbackStore.failAnalysis(database, { id, error: parsed.error, rawResponse });
      logger.warn({ feedbackId: id, reason: parsed.error }, 'AI response rejected');
      return;
    }
    const saved = feedbackStore.completeAnalysis(database, {
      id,
      rawResponse,
      result: parsed.result,
    });
    if (saved) {
      logger.info({ feedbackId: id }, 'Analysis done');
    } else {
      logger.warn({ feedbackId: id }, 'Feedback left ANALYZING before its result was saved');
    }
  };

  const analyze = async ({ id, content }: Feedback): Promise<void> => {
    let rawResponse: string | undefined;
    try {
      rawResponse = await analyzeFeedback(content);
      saveResponse(id, rawResponse);
    } catch (error) {
      // Any failure after the claim must still end in FAILED, or the item would sit in ANALYZING.
      feedbackStore.failAnalysis(database, { id, error: clientSafeMessageOf(error), rawResponse });
      logger.error({ err: error, feedbackId: id }, 'Analysis failed');
    }
  };

  return async (feedbackId: string): Promise<void> => {
    const claimed = feedbackStore.startAnalysis(database, feedbackId);
    if (claimed) {
      await analyze(claimed);
    }
  };
};

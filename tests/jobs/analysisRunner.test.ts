import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as feedbackStore from '../../src/db/feedbackStore.js';
import { openDatabase } from '../../src/db/openDatabase.js';
import type { Database } from '../../src/types/database.js';
import { ANALYSIS_FAILURE_MESSAGES } from '../../src/constants/analysisMessages.js';
import { AnalysisFailedError } from '../../src/errors/analysisErrors.js';
import { createAnalysisRunner } from '../../src/jobs/analysisRunner.js';
import type { AnalysisResult, AnalyzeFeedback } from '../../src/types/analysis.js';
import { silentLogger } from '../helpers/silentLogger.js';

const analysisResult: AnalysisResult = {
  sentiment: 'negative',
  feature_requests: [{ title: 'Faster search', confidence: 0.9 }],
  actionable_insight: 'Search latency is the main complaint.',
};

const VALID_RESPONSE = JSON.stringify(analysisResult);

describe('analysis runner', () => {
  let database: Database;

  beforeEach(() => {
    database = openDatabase(':memory:');
  });

  const saveFeedback = (content = 'Search takes forever') =>
    feedbackStore.saveIfNew(database, content).feedback.id;

  const runWith = (analyzeFeedback: AnalyzeFeedback, feedbackId: string) =>
    createAnalysisRunner({ database, analyzeFeedback, logger: silentLogger })(feedbackId);

  const findFeedback = (id: string) => feedbackStore.findById(database, id);

  it('marks the feedback DONE and stores the response and the result', async () => {
    const id = saveFeedback();

    await runWith(async () => VALID_RESPONSE, id);

    expect(findFeedback(id)).toMatchObject({
      status: 'DONE',
      attempts: 1,
      rawAiResponse: VALID_RESPONSE,
      analysis: analysisResult,
    });
  });

  it('passes the feedback content to the analyzer', async () => {
    const id = saveFeedback('Search takes forever');
    const analyzeFeedback = vi.fn(async () => VALID_RESPONSE);

    await runWith(analyzeFeedback, id);

    expect(analyzeFeedback).toHaveBeenCalledWith('Search takes forever');
  });

  it('marks invalid output FAILED, keeping the raw response and the reason', async () => {
    const id = saveFeedback();

    await runWith(async () => 'Sentiment: negative', id);

    expect(findFeedback(id)).toMatchObject({
      status: 'FAILED',
      rawAiResponse: 'Sentiment: negative',
      lastError: expect.stringContaining('not valid JSON'),
    });
  });

  it('stores the safe message of an analysis failure', async () => {
    const id = saveFeedback();

    await runWith(async () => {
      throw new AnalysisFailedError(ANALYSIS_FAILURE_MESSAGES.serviceUnavailable);
    }, id);

    expect(findFeedback(id)).toMatchObject({
      status: 'FAILED',
      lastError: ANALYSIS_FAILURE_MESSAGES.serviceUnavailable,
    });
  });

  it('stores a generic message for unexpected errors and logs the details instead', async () => {
    const id = saveFeedback();
    const logger = { ...silentLogger, error: vi.fn() };
    const internalError = new Error('connect ECONNREFUSED 10.0.0.5:5432');

    await createAnalysisRunner({
      database,
      analyzeFeedback: async () => {
        throw internalError;
      },
      logger,
    })(id);

    expect(findFeedback(id)?.lastError).toBe(ANALYSIS_FAILURE_MESSAGES.unexpected);
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ err: internalError }),
      expect.any(String),
    );
  });

  it('marks the feedback FAILED, not stuck in ANALYZING, when saving the result throws', async () => {
    const id = saveFeedback();
    database.exec(`
      CREATE TRIGGER reject_done BEFORE UPDATE OF status ON feedback
      WHEN NEW.status = 'DONE'
      BEGIN SELECT RAISE(ABORT, 'disk I/O error'); END;
    `);

    await runWith(async () => VALID_RESPONSE, id);

    expect(findFeedback(id)).toMatchObject({
      status: 'FAILED',
      lastError: ANALYSIS_FAILURE_MESSAGES.unexpected,
      rawAiResponse: VALID_RESPONSE,
    });
  });

  it('does not analyze feedback that is not RECEIVED', async () => {
    const id = saveFeedback();
    feedbackStore.startAnalysis(database, id);
    const analyzeFeedback = vi.fn(async () => VALID_RESPONSE);

    await runWith(analyzeFeedback, id);

    expect(analyzeFeedback).not.toHaveBeenCalled();
  });
});

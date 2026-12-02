import { randomUUID } from 'node:crypto';
import type { AnalysisResult } from '../schemas/analysisResultSchema.js';
import { feedbackQueries } from './feedbackQueries.js';
import type { Database } from './openDatabase.js';
import { prepare } from './sql.js';
import { hashContent } from '../guardrails/contentHash.js';
import { toFeedback, type FeedbackRow } from './feedbackRow.js';
import type { FeedbackStatus } from '../constants/feedbackStatuses.js';
import type { Feedback } from '../types/feedback.js';

export type ListQuery = { status?: FeedbackStatus; limit: number; offset: number };

export type SaveResult = { feedback: Feedback; isDuplicate: boolean };

export type CompletedAnalysis = { id: string; rawResponse: string; result: AnalysisResult };

export type FailedAnalysis = { id: string; error: string; rawResponse?: string };

const now = (): string => new Date().toISOString();

const toOptionalFeedback = (row: FeedbackRow | undefined): Feedback | undefined =>
  row ? toFeedback(row) : undefined;

const changedOneRow = ({ changes }: { changes: number }): boolean => changes === 1;

const findByHash = (database: Database, contentHash: string): Feedback => {
  const row = prepare<FeedbackRow>(database, feedbackQueries.selectByHash).get({ contentHash });
  if (!row) {
    throw new Error(`No feedback found for content hash ${contentHash}`);
  }
  return toFeedback(row);
};

export const saveIfNew = (database: Database, content: string): SaveResult => {
  const contentHash = hashContent(content);
  const inserted = prepare<FeedbackRow>(database, feedbackQueries.insertUnlessDuplicate).get({
    id: randomUUID(),
    content,
    contentHash,
    now: now(),
  });
  return inserted
    ? { feedback: toFeedback(inserted), isDuplicate: false }
    : { feedback: findByHash(database, contentHash), isDuplicate: true };
};

export const findById = (database: Database, id: string): Feedback | undefined =>
  toOptionalFeedback(prepare<FeedbackRow>(database, feedbackQueries.selectById).get({ id }));

export const list = (database: Database, { status, limit, offset }: ListQuery): Feedback[] =>
  prepare<FeedbackRow>(database, feedbackQueries.selectPage)
    .all({ status: status ?? null, limit, offset })
    .map(toFeedback);

export const findIdsByStatus = (database: Database, status: FeedbackStatus): string[] =>
  prepare<{ id: string }>(database, feedbackQueries.selectIdsByStatus)
    .all({ status })
    .map(({ id }) => id);

export const startAnalysis = (database: Database, id: string): Feedback | undefined =>
  toOptionalFeedback(
    prepare<FeedbackRow>(database, feedbackQueries.markAnalyzing).get({ id, now: now() }),
  );

export const completeAnalysis = (
  database: Database,
  { id, rawResponse, result }: CompletedAnalysis,
): boolean =>
  changedOneRow(
    prepare(database, feedbackQueries.markDone).run({
      id,
      rawResponse,
      analysisJson: JSON.stringify(result),
      now: now(),
    }),
  );

export const failAnalysis = (
  database: Database,
  { id, error, rawResponse }: FailedAnalysis,
): boolean =>
  changedOneRow(
    prepare(database, feedbackQueries.markFailed).run({
      id,
      error,
      rawResponse: rawResponse ?? null,
      now: now(),
    }),
  );

export const resetForRetry = (database: Database, id: string): boolean =>
  changedOneRow(prepare(database, feedbackQueries.markReceivedForRetry).run({ id, now: now() }));

export const resetInterrupted = (database: Database): number =>
  prepare(database, feedbackQueries.markInterruptedAsReceived).run({ now: now() }).changes;

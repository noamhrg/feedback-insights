import type { AnalysisResult } from '../types/analysis.js';
import type { Feedback, FeedbackRow } from '../types/feedback.js';

// analysis_json is written only after the result passed schema validation, so it is trusted here.
export const toFeedback = (row: FeedbackRow): Feedback => ({
  id: row.id,
  content: row.content,
  status: row.status,
  attempts: row.attempts,
  lastError: row.last_error ?? undefined,
  rawAiResponse: row.raw_ai_response ?? undefined,
  analysis: row.analysis_json ? (JSON.parse(row.analysis_json) as AnalysisResult) : undefined,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

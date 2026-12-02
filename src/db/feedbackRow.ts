import type { AnalysisResult } from '../schemas/analysisResultSchema.js';
import type { FeedbackStatus } from '../constants/feedbackStatuses.js';
import type { Feedback } from '../types/feedback.js';

export type FeedbackRow = {
  id: string;
  content: string;
  status: FeedbackStatus;
  attempts: number;
  last_error: string | null;
  raw_ai_response: string | null;
  analysis_json: string | null;
  created_at: string;
  updated_at: string;
};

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

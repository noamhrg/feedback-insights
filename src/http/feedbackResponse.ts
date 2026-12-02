import type { Feedback, ListQuery, SaveResult } from '../types/feedback.js';
import type {
  FeedbackDetailResponse,
  FeedbackListResponse,
  FeedbackSummaryResponse,
  SubmitFeedbackResponse,
} from '../types/http.js';

export const toFeedbackSummary = (feedback: Feedback): FeedbackSummaryResponse => ({
  id: feedback.id,
  content: feedback.content,
  status: feedback.status,
  attempts: feedback.attempts,
  last_error: feedback.lastError ?? null,
  analysis: feedback.analysis ?? null,
  created_at: feedback.createdAt,
  updated_at: feedback.updatedAt,
});

// The raw AI response can be long, so only the single-item endpoint returns it.
export const toFeedbackDetail = (feedback: Feedback): FeedbackDetailResponse => ({
  ...toFeedbackSummary(feedback),
  raw_ai_response: feedback.rawAiResponse ?? null,
});

export const toSubmitFeedbackResponse = ({
  feedback,
  isDuplicate,
}: SaveResult): SubmitFeedbackResponse => ({
  ...toFeedbackSummary(feedback),
  duplicate: isDuplicate,
});

export const toFeedbackListResponse = (
  feedback: Feedback[],
  { limit, offset }: ListQuery,
): FeedbackListResponse => ({ items: feedback.map(toFeedbackSummary), limit, offset });

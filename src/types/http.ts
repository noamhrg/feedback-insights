import type { FastifyBaseLogger } from 'fastify';
import type { AnalysisResult } from './analysis.js';
import type { FeedbackActionContext } from './actions.js';
import type { ErrorResponse } from './errors.js';
import type { FeedbackStatus } from './feedback.js';

// The API speaks snake_case, matching the field names of the API contract.
export type FeedbackSummaryResponse = {
  id: string;
  content: string;
  status: FeedbackStatus;
  attempts: number;
  last_error: string | null;
  analysis: AnalysisResult | null;
  created_at: string;
  updated_at: string;
};

export type FeedbackDetailResponse = FeedbackSummaryResponse & { raw_ai_response: string | null };

export type FeedbackRouteDependencies = FeedbackActionContext & { maxContentLength: number };

export type HttpServerDependencies = FeedbackRouteDependencies & {
  loggerInstance?: FastifyBaseLogger;
};

export type SubmitFeedbackResponse = FeedbackSummaryResponse & { duplicate: boolean };

export type FeedbackListResponse = {
  items: FeedbackSummaryResponse[];
  limit: number;
  offset: number;
};

// Shape of Fastify's own request errors (malformed JSON, unsupported media type, …).
export type ErrorWithStatusCode = Error & { statusCode: number };

export type HttpErrorReply = { statusCode: number; body: ErrorResponse };

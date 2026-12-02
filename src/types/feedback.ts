import type { FEEDBACK_STATUSES } from '../constants/feedbackStatuses.js';
import type { AnalysisResult } from './analysis.js';

export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export type Feedback = {
  id: string;
  content: string;
  status: FeedbackStatus;
  attempts: number;
  lastError?: string;
  rawAiResponse?: string;
  analysis?: AnalysisResult;
  createdAt: string;
  updatedAt: string;
};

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

export type ListQuery = { status?: FeedbackStatus; limit: number; offset: number };

export type SaveResult = { feedback: Feedback; isDuplicate: boolean };

export type CompletedAnalysis = { id: string; rawResponse: string; result: AnalysisResult };

export type FailedAnalysis = { id: string; error: string; rawResponse?: string };

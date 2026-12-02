import type { AnalysisResult } from '../ai/analysisResultSchema.js';
import type { FeedbackStatus } from '../constants/feedbackStatuses.js';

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

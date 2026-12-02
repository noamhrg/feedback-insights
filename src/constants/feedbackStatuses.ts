export const FEEDBACK_STATUSES = ['RECEIVED', 'ANALYZING', 'DONE', 'FAILED'] as const;

export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

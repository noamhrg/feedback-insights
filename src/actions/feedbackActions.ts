import * as feedbackStore from '../db/feedbackStore.js';
import { ConflictError, NotFoundError } from '../errors/appErrors.js';
import type { FeedbackActionContext } from '../types/actions.js';
import type { Feedback, ListQuery, SaveResult } from '../types/feedback.js';

export const submitFeedback = (
  { database, queue }: FeedbackActionContext,
  content: string,
): SaveResult => {
  const saved = feedbackStore.saveIfNew(database, content);
  if (!saved.isDuplicate) {
    queue.enqueue(saved.feedback.id);
  }
  return saved;
};

export const listFeedback = ({ database }: FeedbackActionContext, query: ListQuery): Feedback[] =>
  feedbackStore.list(database, query);

export const getFeedback = ({ database }: FeedbackActionContext, id: string): Feedback => {
  const feedback = feedbackStore.findById(database, id);
  if (!feedback) {
    throw new NotFoundError(`Feedback ${id} not found`);
  }
  return feedback;
};

export const retryAnalysis = (context: FeedbackActionContext, id: string): Feedback => {
  const { database, queue } = context;
  if (!feedbackStore.resetForRetry(database, id)) {
    const { status } = getFeedback(context, id);
    throw new ConflictError(`Only FAILED feedback can be retried; feedback ${id} is ${status}`);
  }
  queue.enqueue(id);
  return getFeedback(context, id);
};

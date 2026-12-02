import type { FastifyInstance } from 'fastify';
import * as feedbackActions from '../actions/feedbackActions.js';
import { HTTP_STATUS } from '../constants/http.js';
import {
  toFeedbackDetail,
  toFeedbackListResponse,
  toFeedbackSummary,
  toSubmitFeedbackResponse,
} from '../http/feedbackResponse.js';
import {
  createSubmitFeedbackSchema,
  feedbackIdParamsSchema,
  listFeedbackQuerySchema,
  parseRequest,
} from '../schemas/feedbackRequestSchemas.js';
import type { FeedbackRouteDependencies } from '../types/http.js';

export const registerFeedbackRoutes = (
  server: FastifyInstance,
  { maxContentLength, ...context }: FeedbackRouteDependencies,
): void => {
  const submitFeedbackSchema = createSubmitFeedbackSchema(maxContentLength);

  server.post('/feedback', async (request, reply) => {
    const { content } = parseRequest(submitFeedbackSchema, request.body);
    const saved = feedbackActions.submitFeedback(context, content);
    return reply
      .code(saved.isDuplicate ? HTTP_STATUS.ok : HTTP_STATUS.accepted)
      .send(toSubmitFeedbackResponse(saved));
  });

  server.get('/feedback', async (request) => {
    const query = parseRequest(listFeedbackQuerySchema, request.query);
    return toFeedbackListResponse(feedbackActions.listFeedback(context, query), query);
  });

  server.get('/feedback/:id', async (request) => {
    const { id } = parseRequest(feedbackIdParamsSchema, request.params);
    return toFeedbackDetail(feedbackActions.getFeedback(context, id));
  });

  server.post('/feedback/:id/retry', async (request, reply) => {
    const { id } = parseRequest(feedbackIdParamsSchema, request.params);
    const feedback = feedbackActions.retryAnalysis(context, id);
    return reply.code(HTTP_STATUS.accepted).send(toFeedbackSummary(feedback));
  });
};

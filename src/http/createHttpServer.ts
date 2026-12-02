import Fastify, { type FastifyInstance } from 'fastify';
import { HTTP_STATUS } from '../constants/http.js';
import { registerFeedbackRoutes } from '../routes/feedbackRoutes.js';
import type { HttpServerDependencies } from '../types/http.js';
import { errorResponse, toHttpErrorReply } from './httpErrors.js';

export const createHttpServer = ({
  loggerInstance,
  ...routeDependencies
}: HttpServerDependencies): FastifyInstance => {
  const server: FastifyInstance = loggerInstance
    ? Fastify({ loggerInstance })
    : Fastify({ logger: false });

  server.setErrorHandler((error, request, reply) => {
    const { statusCode, body } = toHttpErrorReply(error);
    if (statusCode >= HTTP_STATUS.internalServerError) {
      request.log.error({ err: error }, 'Unhandled error');
    }
    return reply.code(statusCode).send(body);
  });

  server.setNotFoundHandler((request, reply) =>
    reply
      .code(HTTP_STATUS.notFound)
      .send(errorResponse('NOT_FOUND', `Route ${request.method} ${request.url} not found`)),
  );

  registerFeedbackRoutes(server, routeDependencies);
  return server;
};

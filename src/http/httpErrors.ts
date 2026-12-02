import { HTTP_STATUS } from '../constants/http.js';
import { AppError } from '../errors/appErrors.js';
import type { ErrorCode, ErrorResponse } from '../types/errors.js';
import type { ErrorWithStatusCode, HttpErrorReply } from '../types/http.js';

const STATUS_BY_ERROR_CODE: Record<ErrorCode, number> = {
  INVALID_REQUEST: HTTP_STATUS.badRequest,
  NOT_FOUND: HTTP_STATUS.notFound,
  CONFLICT: HTTP_STATUS.conflict,
  INTERNAL_ERROR: HTTP_STATUS.internalServerError,
};

export const errorResponse = (code: ErrorCode, message: string): ErrorResponse => ({
  error: { code, message },
});

const hasClientErrorStatus = (error: unknown): error is ErrorWithStatusCode =>
  error instanceof Error &&
  'statusCode' in error &&
  typeof error.statusCode === 'number' &&
  error.statusCode >= HTTP_STATUS.badRequest &&
  error.statusCode < HTTP_STATUS.internalServerError;

// One place decides what every error looks like on the wire. Unexpected errors never leak
// their message to the client.
export const toHttpErrorReply = (error: unknown): HttpErrorReply => {
  if (error instanceof AppError) {
    return {
      statusCode: STATUS_BY_ERROR_CODE[error.code],
      body: errorResponse(error.code, error.message),
    };
  }
  if (hasClientErrorStatus(error)) {
    // Fastify's own request errors, such as a malformed JSON body.
    return {
      statusCode: error.statusCode,
      body: errorResponse('INVALID_REQUEST', error.message),
    };
  }
  return {
    statusCode: HTTP_STATUS.internalServerError,
    body: errorResponse('INTERNAL_ERROR', 'Something went wrong'),
  };
};

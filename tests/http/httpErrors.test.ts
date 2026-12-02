import { describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError } from '../../src/errors/appErrors.js';
import { toHttpErrorReply } from '../../src/http/httpErrors.js';

describe('toHttpErrorReply', () => {
  it('maps app errors to their HTTP status with their message', () => {
    expect(toHttpErrorReply(new NotFoundError('Feedback 1 not found'))).toEqual({
      statusCode: 404,
      body: { error: { code: 'NOT_FOUND', message: 'Feedback 1 not found' } },
    });
    expect(toHttpErrorReply(new ConflictError('not FAILED')).statusCode).toBe(409);
  });

  it('hides the details of unexpected errors behind a generic 500', () => {
    const reply = toHttpErrorReply(new Error('SQLITE_CORRUPT at /var/data/feedback.db'));

    expect(reply).toEqual({
      statusCode: 500,
      body: { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } },
    });
  });
});

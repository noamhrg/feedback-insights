import type { ErrorCode } from '../types/errors.js';

// Expected failures the client can act on. They carry an error code, not an HTTP status,
// so actions stay independent of HTTP; the HTTP layer maps codes to statuses.
export class AppError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

export class InvalidRequestError extends AppError {
  constructor(message: string) {
    super('INVALID_REQUEST', message);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string) {
    super('NOT_FOUND', message);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super('CONFLICT', message);
  }
}

import type { ERROR_CODES } from '../constants/http.js';

export type ErrorCode = (typeof ERROR_CODES)[number];

export type ErrorResponse = { error: { code: ErrorCode; message: string } };

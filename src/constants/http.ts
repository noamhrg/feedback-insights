export const HTTP_STATUS = {
  ok: 200,
  accepted: 202,
  badRequest: 400,
  notFound: 404,
  conflict: 409,
  internalServerError: 500,
} as const;

export const ERROR_CODES = ['INVALID_REQUEST', 'NOT_FOUND', 'CONFLICT', 'INTERNAL_ERROR'] as const;

export const DEFAULT_PAGE_SIZE = 20;

export const MAX_PAGE_SIZE = 100;

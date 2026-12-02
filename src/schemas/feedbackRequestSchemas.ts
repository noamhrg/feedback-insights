import { z } from 'zod';
import { FEEDBACK_STATUSES } from '../constants/feedbackStatuses.js';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '../constants/http.js';
import { InvalidRequestError } from '../errors/appErrors.js';

export const createSubmitFeedbackSchema = (maxContentLength: number) =>
  z.strictObject({
    content: z
      .string()
      .trim()
      .min(1, 'must not be blank')
      .max(maxContentLength, `must be at most ${maxContentLength} characters`),
  });

export const listFeedbackQuerySchema = z.object({
  status: z.enum(FEEDBACK_STATUSES).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  offset: z.coerce.number().int().min(0).default(0),
});

export const feedbackIdParamsSchema = z.object({ id: z.uuid() });

export const parseRequest = <Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
): z.infer<Schema> => {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new InvalidRequestError(z.prettifyError(parsed.error));
  }
  return parsed.data;
};

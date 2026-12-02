import { z } from 'zod';
import type { Config } from './types/config.js';

export const configSchema = z
  .object({
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_PATH: z.string().min(1).default('./feedback.db'),
    ANTHROPIC_API_KEY: z.string().min(1, 'ANTHROPIC_API_KEY is required'),
    ANTHROPIC_MODEL: z.string().min(1).default('claude-haiku-5-5'),
    ANALYSIS_CONCURRENCY: z.coerce.number().int().positive().default(2),
    MAX_CONTENT_LENGTH: z.coerce.number().int().positive().default(5000),
  })
  .transform((environment) => ({
    port: environment.PORT,
    databasePath: environment.DATABASE_PATH,
    anthropicApiKey: environment.ANTHROPIC_API_KEY,
    anthropicModel: environment.ANTHROPIC_MODEL,
    analysisConcurrency: environment.ANALYSIS_CONCURRENCY,
    maxContentLength: environment.MAX_CONTENT_LENGTH,
  }));

export const loadConfig = (environment: NodeJS.ProcessEnv = process.env): Config => {
  const parsed = configSchema.safeParse(environment);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
};

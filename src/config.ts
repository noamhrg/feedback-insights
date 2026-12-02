import { z } from 'zod';

const environmentSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_PATH: z.string().min(1).default('./feedback.db'),
  ANTHROPIC_API_KEY: z.string().min(1, 'is required'),
  ANTHROPIC_MODEL: z.string().min(1).default('claude-haiku-5-5'),
  ANALYSIS_CONCURRENCY: z.coerce.number().int().positive().default(2),
  MAX_CONTENT_LENGTH: z.coerce.number().int().positive().default(5000),
});

export type Config = {
  port: number;
  databasePath: string;
  anthropicApiKey: string;
  anthropicModel: string;
  analysisConcurrency: number;
  maxContentLength: number;
};

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): Config {
  const parsed = environmentSchema.safeParse(environment);
  if (!parsed.success) {
    throw new Error(`Invalid environment: ${describeIssues(parsed.error)}`);
  }

  const variables = parsed.data;
  return {
    port: variables.PORT,
    databasePath: variables.DATABASE_PATH,
    anthropicApiKey: variables.ANTHROPIC_API_KEY,
    anthropicModel: variables.ANTHROPIC_MODEL,
    analysisConcurrency: variables.ANALYSIS_CONCURRENCY,
    maxContentLength: variables.MAX_CONTENT_LENGTH,
  };
}

function describeIssues(error: z.ZodError): string {
  return error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`).join('; ');
}

export const CONFIG_DEFAULTS = {
  port: 3000,
  databasePath: './feedback.db',
  anthropicModel: 'claude-haiku-5-5',
  analysisConcurrency: 2,
  maxContentLength: 5000,
} as const;

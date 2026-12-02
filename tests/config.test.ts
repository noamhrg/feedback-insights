import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

describe('loadConfig', () => {
  it('applies defaults when only the API key is set', () => {
    const config = loadConfig({ ANTHROPIC_API_KEY: 'test-key' });

    expect(config).toEqual({
      port: 3000,
      databasePath: './feedback.db',
      anthropicApiKey: 'test-key',
      anthropicModel: 'claude-haiku-5-5',
      analysisConcurrency: 2,
      maxContentLength: 5000,
    });
  });

  it('reads numeric overrides from strings', () => {
    const config = loadConfig({
      ANTHROPIC_API_KEY: 'test-key',
      PORT: '8080',
      ANALYSIS_CONCURRENCY: '4',
    });

    expect(config.port).toBe(8080);
    expect(config.analysisConcurrency).toBe(4);
  });

  it('rejects a missing API key with a message naming the variable', () => {
    expect(() => loadConfig({})).toThrow(/ANTHROPIC_API_KEY/);
  });

  it('rejects a non-numeric port', () => {
    expect(() => loadConfig({ ANTHROPIC_API_KEY: 'test-key', PORT: 'abc' })).toThrow(/PORT/);
  });
});

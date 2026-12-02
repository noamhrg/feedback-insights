import { describe, expect, it } from 'vitest';
import { hashContent, normalizeContent } from '../../src/guardrails/contentHash.js';

describe('normalizeContent', () => {
  it('trims, collapses whitespace and lowercases', () => {
    expect(normalizeContent('  Great \n\t APP  ')).toBe('great app');
  });
});

describe('hashContent', () => {
  it('gives the same hash for text that differs only in case and whitespace', () => {
    expect(hashContent('  Great  App ')).toBe(hashContent('great app'));
  });

  it('gives different hashes for different text', () => {
    expect(hashContent('great app')).not.toBe(hashContent('great apps'));
  });

  it('returns a hex SHA-256 digest', () => {
    expect(hashContent('great app')).toMatch(/^[0-9a-f]{64}$/);
  });
});

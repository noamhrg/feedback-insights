import { describe, expect, it } from 'vitest';
import { parseAnalysisResult } from '../../src/schemas/analysisResultSchema.js';

const validResult = {
  sentiment: 'negative',
  feature_requests: [{ title: 'Dark mode', confidence: 0.85 }],
  actionable_insight: 'Prioritise a dark theme for night-time users.',
};

const parseObject = (value: unknown) => parseAnalysisResult(JSON.stringify(value));

describe('parseAnalysisResult', () => {
  it('accepts a response that matches the schema', () => {
    expect(parseObject(validResult)).toEqual({ ok: true, result: validResult });
  });

  it('accepts an empty list of feature requests', () => {
    const parsed = parseObject({ ...validResult, feature_requests: [] });

    expect(parsed.ok).toBe(true);
  });

  it('rejects text that is not JSON', () => {
    const parsed = parseAnalysisResult('The sentiment is negative.');

    expect(parsed).toEqual({ ok: false, error: expect.stringContaining('not valid JSON') });
  });

  it('rejects JSON wrapped in a markdown code fence', () => {
    const parsed = parseAnalysisResult('```json\n' + JSON.stringify(validResult) + '\n```');

    expect(parsed.ok).toBe(false);
  });

  it.each([1.2, -0.1])('rejects a confidence of %s, outside 0 to 1', (confidence) => {
    const parsed = parseObject({
      ...validResult,
      feature_requests: [{ title: 'Dark mode', confidence }],
    });

    expect(parsed.ok).toBe(false);
  });

  it('rejects a sentiment outside the allowed values', () => {
    expect(parseObject({ ...validResult, sentiment: 'mixed' }).ok).toBe(false);
  });

  it('rejects a response missing actionable_insight', () => {
    const withoutInsight = {
      sentiment: validResult.sentiment,
      feature_requests: validResult.feature_requests,
    };

    expect(parseObject(withoutInsight)).toEqual({
      ok: false,
      error: expect.stringContaining('actionable_insight'),
    });
  });

  it('rejects a response with an unexpected extra key', () => {
    expect(parseObject({ ...validResult, summary: 'extra' }).ok).toBe(false);
  });

  it('rejects a blank feature request title', () => {
    const parsed = parseObject({
      ...validResult,
      feature_requests: [{ title: '   ', confidence: 0.5 }],
    });

    expect(parsed.ok).toBe(false);
  });
});

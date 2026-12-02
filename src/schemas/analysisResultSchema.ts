import { z } from 'zod';

const nonBlankText = z.string().regex(/\S/, 'must not be blank');

export const analysisResultSchema = z.strictObject({
  sentiment: z.enum(['positive', 'neutral', 'negative']),
  feature_requests: z.array(
    z.strictObject({
      title: nonBlankText,
      confidence: z.number().min(0).max(1),
    }),
  ),
  actionable_insight: nonBlankText,
});

// The result keeps the spec's snake_case shape end to end: it is a contract shared by the
// LLM, the database and the API, so one schema defines it and no layer re-maps it.
export type AnalysisResult = z.infer<typeof analysisResultSchema>;

export type ParsedAnalysis = { ok: true; result: AnalysisResult } | { ok: false; error: string };

const parseJson = (text: string): { ok: true; value: unknown } | { ok: false } => {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
};

export const parseAnalysisResult = (rawResponse: string): ParsedAnalysis => {
  const json = parseJson(rawResponse);
  if (!json.ok) {
    return { ok: false, error: 'AI response is not valid JSON' };
  }

  const validation = analysisResultSchema.safeParse(json.value);
  return validation.success
    ? { ok: true, result: validation.data }
    : {
        ok: false,
        error: `AI response does not match the schema:\n${z.prettifyError(validation.error)}`,
      };
};

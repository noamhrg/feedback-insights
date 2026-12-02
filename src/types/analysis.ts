import type Anthropic from '@anthropic-ai/sdk';
import type { z } from 'zod';
import type { analysisResultSchema } from '../schemas/analysisResultSchema.js';

// The result keeps the spec's snake_case shape end to end: it is a contract shared by the
// LLM, the database and the API, so one schema defines it and no layer re-maps it.
export type AnalysisResult = z.infer<typeof analysisResultSchema>;

export type ParsedAnalysis = { ok: true; result: AnalysisResult } | { ok: false; error: string };

export type ParsedJson = { ok: true; value: unknown } | { ok: false };

// Sends feedback text to an LLM and resolves with the model's raw text reply, unvalidated.
// Validation is deliberately not the analyzer's job, so the raw reply can always be stored.
export type AnalyzeFeedback = (content: string) => Promise<string>;

// Body of an error response from the Claude API, as far as we read it.
export type ClaudeApiErrorBody = { error?: { message?: string } } | undefined;

export type ClaudeAnalyzerOptions = { client: Anthropic; model: string };

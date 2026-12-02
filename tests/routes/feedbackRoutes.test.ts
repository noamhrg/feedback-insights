import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../../src/db/openDatabase.js';
import { createHttpServer } from '../../src/http/createHttpServer.js';
import { createAnalysisQueue } from '../../src/jobs/analysisQueue.js';
import { createAnalysisRunner } from '../../src/jobs/analysisRunner.js';
import type { AnalysisResult } from '../../src/types/analysis.js';
import type { AnalysisQueue } from '../../src/types/jobs.js';
import { silentLogger } from '../helpers/silentLogger.js';

const MAX_CONTENT_LENGTH = 5000;

const analysisResult: AnalysisResult = {
  sentiment: 'positive',
  feature_requests: [{ title: 'Snooze emails', confidence: 0.8 }],
  actionable_insight: 'Users want to snooze emails until later.',
};

describe('feedback routes', () => {
  let server: FastifyInstance;
  let queue: AnalysisQueue;
  let modelReply: () => Promise<string>;

  beforeEach(async () => {
    modelReply = async () => JSON.stringify(analysisResult);
    const database = openDatabase(':memory:');
    const runJob = createAnalysisRunner({
      database,
      analyzeFeedback: () => modelReply(),
      logger: silentLogger,
    });
    queue = createAnalysisQueue({ runJob, concurrency: 2, logger: silentLogger });
    server = createHttpServer({ database, queue, maxContentLength: MAX_CONTENT_LENGTH });
    await server.ready();
  });

  afterEach(async () => {
    await server.close();
  });

  const submit = (payload: object) => server.inject({ method: 'POST', url: '/feedback', payload });
  const get = (url: string) => server.inject({ method: 'GET', url });
  const retry = (id: string) => server.inject({ method: 'POST', url: `/feedback/${id}/retry` });

  describe('POST /feedback', () => {
    it('accepts new feedback with 202 without waiting for the analysis', async () => {
      const response = await submit({ content: 'I love the unified inbox' });

      expect(response.statusCode).toBe(202);
      expect(response.json()).toMatchObject({
        content: 'I love the unified inbox',
        status: 'RECEIVED',
        duplicate: false,
        analysis: null,
      });
      expect(response.json()).toHaveProperty('created_at');
    });

    it('analyzes the feedback in the background until it is DONE', async () => {
      const { id } = (await submit({ content: 'I love the unified inbox' })).json();
      await queue.whenIdle();

      const response = await get(`/feedback/${id}`);

      expect(response.json()).toMatchObject({
        status: 'DONE',
        attempts: 1,
        analysis: analysisResult,
        raw_ai_response: JSON.stringify(analysisResult),
      });
    });

    it('returns the existing feedback with 200 for a duplicate, even when sent in parallel', async () => {
      const [first, second] = await Promise.all([
        submit({ content: 'Dark mode please' }),
        submit({ content: '  dark MODE please ' }),
      ]);

      expect(first?.json().id).toBe(second?.json().id);
      expect([first?.statusCode, second?.statusCode].sort()).toEqual([200, 202]);
      expect((await get('/feedback')).json().items).toHaveLength(1);
    });

    it.each([
      ['an empty string', { content: '' }],
      ['whitespace only', { content: '   \n ' }],
      ['content over the length limit', { content: 'a'.repeat(MAX_CONTENT_LENGTH + 1) }],
      ['a number', { content: 42 }],
      ['a missing content field', {}],
      ['an unexpected extra field', { content: 'fine', status: 'DONE' }],
    ])('rejects %s with 400 and saves nothing', async (_case, payload) => {
      const response = await submit(payload);

      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ error: { code: 'INVALID_REQUEST' } });
      expect((await get('/feedback')).json().items).toEqual([]);
    });

    it('rejects a request with no body with 400', async () => {
      const response = await server.inject({ method: 'POST', url: '/feedback' });

      expect(response.statusCode).toBe(400);
    });

    it('rejects malformed JSON with 400', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/feedback',
        headers: { 'content-type': 'application/json' },
        payload: '{"content": ',
      });

      expect(response.statusCode).toBe(400);
      expect(response.json()).toHaveProperty('error.code');
    });
  });

  describe('failure and retry', () => {
    it('marks invalid AI output FAILED, then retries it to DONE', async () => {
      modelReply = async () => 'Sorry, I cannot produce JSON';
      const { id } = (await submit({ content: 'Calendar sync is broken' })).json();
      await queue.whenIdle();

      expect((await get(`/feedback/${id}`)).json()).toMatchObject({
        status: 'FAILED',
        last_error: expect.stringContaining('not valid JSON'),
        raw_ai_response: 'Sorry, I cannot produce JSON',
      });

      modelReply = async () => JSON.stringify(analysisResult);
      const retried = await retry(id);
      await queue.whenIdle();

      expect(retried.statusCode).toBe(202);
      expect(retried.json()).toMatchObject({ status: 'RECEIVED', last_error: null });
      expect((await get(`/feedback/${id}`)).json()).toMatchObject({ status: 'DONE', attempts: 2 });
    });

    it('refuses to retry feedback that is not FAILED with 409', async () => {
      const { id } = (await submit({ content: 'Works great' })).json();
      await queue.whenIdle();

      const response = await retry(id);

      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ error: { code: 'CONFLICT' } });
    });

    it('returns 404 when retrying unknown feedback', async () => {
      expect((await retry(randomUUID())).statusCode).toBe(404);
    });
  });

  describe('GET /feedback', () => {
    it('lists feedback newest first with status and analysis', async () => {
      await submit({ content: 'first' });
      await submit({ content: 'second' });
      await queue.whenIdle();

      const body = (await get('/feedback')).json();

      expect(body).toMatchObject({ limit: 20, offset: 0 });
      expect(body.items.map((item: { content: string }) => item.content)).toEqual([
        'second',
        'first',
      ]);
      expect(body.items[0]).toMatchObject({ status: 'DONE', analysis: analysisResult });
      expect(body.items[0]).not.toHaveProperty('raw_ai_response');
    });

    it('filters by status', async () => {
      modelReply = async () => 'not json';
      await submit({ content: 'will fail' });
      await queue.whenIdle();
      modelReply = async () => JSON.stringify(analysisResult);
      await submit({ content: 'will succeed' });
      await queue.whenIdle();

      const failed = (await get('/feedback?status=FAILED')).json().items;

      expect(failed).toHaveLength(1);
      expect(failed[0]).toMatchObject({ content: 'will fail', status: 'FAILED' });
    });

    it.each([
      '/feedback?status=UNKNOWN',
      '/feedback?limit=0',
      '/feedback?limit=101',
      '/feedback?offset=-1',
    ])('rejects the invalid query %s with 400', async (url) => {
      expect((await get(url)).statusCode).toBe(400);
    });
  });

  describe('GET /feedback/:id', () => {
    it('returns 404 for unknown feedback', async () => {
      const response = await get(`/feedback/${randomUUID()}`);

      expect(response.statusCode).toBe(404);
      expect(response.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
    });

    it('rejects an id that is not a UUID with 400', async () => {
      expect((await get("/feedback/x' OR '1'='1")).statusCode).toBe(400);
    });
  });

  it('serves the demo page at /', async () => {
    const response = await get('/');

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('text/html');
  });

  it('answers unknown routes with 404 in the same error shape', async () => {
    const response = await get('/nope');

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });
});

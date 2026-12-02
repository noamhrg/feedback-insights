import { beforeEach, describe, expect, it } from 'vitest';
import type { AnalysisResult } from '../../src/types/analysis.js';
import { openDatabase } from '../../src/db/openDatabase.js';
import type { Database } from '../../src/types/database.js';
import * as feedbackStore from '../../src/db/feedbackStore.js';
import type { FeedbackStatus } from '../../src/types/feedback.js';

const analysisResult: AnalysisResult = {
  sentiment: 'positive',
  feature_requests: [{ title: 'Offline mode', confidence: 0.7 }],
  actionable_insight: 'Users want to read mail offline.',
};

const RAW_RESPONSE = JSON.stringify(analysisResult);

const FIRST_PAGE = { limit: 10, offset: 0 };

describe('feedback store', () => {
  let database: Database;

  beforeEach(() => {
    database = openDatabase(':memory:');
  });

  const save = (content: string) => feedbackStore.saveIfNew(database, content);

  const saveAndStartAnalysis = (content: string): string => {
    const { feedback } = save(content);
    feedbackStore.startAnalysis(database, feedback.id);
    return feedback.id;
  };

  const saveAsFailed = (content: string): string => {
    const id = saveAndStartAnalysis(content);
    feedbackStore.failAnalysis(database, { id, error: 'model timed out' });
    return id;
  };

  const statusOf = (id: string) => feedbackStore.findById(database, id)?.status;

  describe('saveIfNew', () => {
    it('saves new feedback as RECEIVED with no attempts', () => {
      const { feedback, isDuplicate } = save('Love the unified inbox');

      expect(isDuplicate).toBe(false);
      expect(feedback).toMatchObject({
        content: 'Love the unified inbox',
        status: 'RECEIVED',
        attempts: 0,
      });
      expect(feedback.createdAt).toBe(feedback.updatedAt);
    });

    it('returns the existing feedback for text that differs only in case and whitespace', () => {
      const first = save('Love the unified inbox');
      const second = save('  love THE unified   inbox ');

      expect(second.isDuplicate).toBe(true);
      expect(second.feedback.id).toBe(first.feedback.id);
      expect(feedbackStore.list(database, FIRST_PAGE)).toHaveLength(1);
    });
  });

  describe('findById', () => {
    it('returns undefined for an unknown id', () => {
      expect(feedbackStore.findById(database, 'missing')).toBeUndefined();
    });
  });

  describe('startAnalysis', () => {
    it('moves RECEIVED to ANALYZING and counts the attempt', () => {
      const { feedback } = save('Search is slow');

      const started = feedbackStore.startAnalysis(database, feedback.id);

      expect(started).toMatchObject({ status: 'ANALYZING', attempts: 1 });
    });

    it('claims an item only once', () => {
      const id = saveAndStartAnalysis('Search is slow');

      expect(feedbackStore.startAnalysis(database, id)).toBeUndefined();
    });
  });

  describe('completeAnalysis', () => {
    it('stores the raw response and the validated result', () => {
      const id = saveAndStartAnalysis('Please add offline mode');

      expect(
        feedbackStore.completeAnalysis(database, {
          id,
          rawResponse: RAW_RESPONSE,
          result: analysisResult,
        }),
      ).toBe(true);
      expect(feedbackStore.findById(database, id)).toMatchObject({
        status: 'DONE',
        rawAiResponse: RAW_RESPONSE,
        analysis: analysisResult,
      });
    });

    it('refuses an item that is not ANALYZING', () => {
      const { feedback } = save('Please add offline mode');

      expect(
        feedbackStore.completeAnalysis(database, {
          id: feedback.id,
          rawResponse: RAW_RESPONSE,
          result: analysisResult,
        }),
      ).toBe(false);
      expect(statusOf(feedback.id)).toBe('RECEIVED');
    });
  });

  describe('failAnalysis', () => {
    it('stores the error and the raw response that caused it', () => {
      const id = saveAndStartAnalysis('Calendar sync broke');

      expect(
        feedbackStore.failAnalysis(database, {
          id,
          error: 'AI response is not valid JSON',
          rawResponse: 'not json',
        }),
      ).toBe(true);
      expect(feedbackStore.findById(database, id)).toMatchObject({
        status: 'FAILED',
        lastError: 'AI response is not valid JSON',
        rawAiResponse: 'not json',
      });
    });
  });

  describe('resetForRetry', () => {
    it('moves FAILED back to RECEIVED and clears the error', () => {
      const id = saveAsFailed('Calendar sync broke');

      expect(feedbackStore.resetForRetry(database, id)).toBe(true);
      const retried = feedbackStore.findById(database, id);
      expect(retried?.status).toBe('RECEIVED');
      expect(retried?.lastError).toBeUndefined();
    });

    it('refuses an item that is not FAILED', () => {
      const id = saveAndStartAnalysis('Calendar sync broke');
      feedbackStore.completeAnalysis(database, {
        id,
        rawResponse: RAW_RESPONSE,
        result: analysisResult,
      });

      expect(feedbackStore.resetForRetry(database, id)).toBe(false);
      expect(statusOf(id)).toBe('DONE');
    });
  });

  describe('resetInterrupted', () => {
    it('moves every ANALYZING item back to RECEIVED', () => {
      const interruptedId = saveAndStartAnalysis('Attachments fail to upload');
      const { feedback: waiting } = save('Love the new theme');

      expect(feedbackStore.resetInterrupted(database)).toBe(1);
      expect(feedbackStore.findIdsByStatus(database, 'RECEIVED').sort()).toEqual(
        [interruptedId, waiting.id].sort(),
      );
    });
  });

  describe('SQL injection', () => {
    const DROP_TABLE_PAYLOAD = "nice app'); DROP TABLE feedback; --";
    const ALWAYS_TRUE_PAYLOAD = "x' OR '1'='1";

    it('stores injection text literally and leaves the table intact', () => {
      const { feedback } = save(DROP_TABLE_PAYLOAD);

      expect(feedbackStore.findById(database, feedback.id)?.content).toBe(DROP_TABLE_PAYLOAD);
      expect(feedbackStore.list(database, FIRST_PAGE)).toHaveLength(1);
    });

    it('treats an injected id as a plain value that matches nothing', () => {
      save('Love the unified inbox');

      expect(feedbackStore.findById(database, ALWAYS_TRUE_PAYLOAD)).toBeUndefined();
      expect(feedbackStore.startAnalysis(database, ALWAYS_TRUE_PAYLOAD)).toBeUndefined();
    });

    it('treats an injected status filter as a plain value that matches nothing', () => {
      save('Love the unified inbox');

      const injectedStatus = ALWAYS_TRUE_PAYLOAD as FeedbackStatus;

      expect(feedbackStore.list(database, { ...FIRST_PAGE, status: injectedStatus })).toEqual([]);
    });

    it('stores an AI response containing SQL literally', () => {
      const id = saveAndStartAnalysis('Calendar sync broke');
      const maliciousResponse = `${ALWAYS_TRUE_PAYLOAD}; DELETE FROM feedback; --`;

      feedbackStore.failAnalysis(database, {
        id,
        error: 'AI response is not valid JSON',
        rawResponse: maliciousResponse,
      });

      expect(feedbackStore.findById(database, id)?.rawAiResponse).toBe(maliciousResponse);
      expect(feedbackStore.list(database, FIRST_PAGE)).toHaveLength(1);
    });
  });

  describe('list', () => {
    const contentsOf = (feedback: { content: string }[]) => feedback.map((item) => item.content);

    it('returns newest first', () => {
      save('first');
      save('second');
      save('third');

      expect(contentsOf(feedbackStore.list(database, FIRST_PAGE))).toEqual([
        'third',
        'second',
        'first',
      ]);
    });

    it('filters by status', () => {
      const failedId = saveAsFailed('broken');
      save('fine');

      const failed = feedbackStore.list(database, { ...FIRST_PAGE, status: 'FAILED' });

      expect(failed.map((feedback) => feedback.id)).toEqual([failedId]);
    });

    it('pages with limit and offset', () => {
      save('first');
      save('second');
      save('third');

      expect(contentsOf(feedbackStore.list(database, { limit: 1, offset: 1 }))).toEqual(['second']);
    });
  });
});

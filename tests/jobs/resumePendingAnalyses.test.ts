import { describe, expect, it } from 'vitest';
import * as feedbackStore from '../../src/db/feedbackStore.js';
import { openDatabase } from '../../src/db/openDatabase.js';
import { resumePendingAnalyses } from '../../src/jobs/resumePendingAnalyses.js';

describe('resumePendingAnalyses', () => {
  it('requeues feedback that was waiting or interrupted mid-analysis', () => {
    const database = openDatabase(':memory:');
    const interrupted = feedbackStore.saveIfNew(database, 'Crashed mid-analysis').feedback.id;
    feedbackStore.startAnalysis(database, interrupted);
    const waiting = feedbackStore.saveIfNew(database, 'Never started').feedback.id;
    const enqueued: string[] = [];

    const resumedCount = resumePendingAnalyses(database, { enqueue: (id) => enqueued.push(id) });

    expect(resumedCount).toBe(2);
    expect(enqueued.sort()).toEqual([interrupted, waiting].sort());
    expect(feedbackStore.findById(database, interrupted)?.status).toBe('RECEIVED');
  });
});

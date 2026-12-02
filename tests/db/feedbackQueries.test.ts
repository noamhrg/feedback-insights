import { describe, expect, it } from 'vitest';
import { feedbackQueries } from '../../src/db/feedbackQueries.js';
import { openDatabase } from '../../src/db/openDatabase.js';

const PAGE = { limit: 20, offset: 0 };

const queryPlanOf = (query: string, parameters: object): string => {
  const database = openDatabase(':memory:');
  return database
    .prepare<object, { detail: string }>(`EXPLAIN QUERY PLAN ${query}`)
    .all(parameters)
    .map((step) => step.detail)
    .join(' | ');
};

// Guards against full table scans: at 500k rows a scan took ~92 ms against ~0.01 ms with the index.
describe('feedback query plans', () => {
  it('pages by status through the (status, created_at) index without sorting', () => {
    const plan = queryPlanOf(feedbackQueries.selectPageByStatus, { ...PAGE, status: 'FAILED' });

    expect(plan).toContain('SEARCH feedback USING INDEX feedback_status_created_at_index');
    expect(plan).not.toContain('TEMP B-TREE');
  });

  it('pages unfiltered feedback through the created_at index without sorting', () => {
    const plan = queryPlanOf(feedbackQueries.selectPage, PAGE);

    expect(plan).toContain('USING INDEX feedback_created_at_index');
    expect(plan).not.toContain('TEMP B-TREE');
  });

  it('finds ids by status through the index without sorting', () => {
    const plan = queryPlanOf(feedbackQueries.selectIdsByStatus, { status: 'RECEIVED' });

    expect(plan).toContain('USING');
    expect(plan).toContain('feedback_status_created_at_index');
    expect(plan).not.toContain('TEMP B-TREE');
  });
});

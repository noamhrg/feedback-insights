import * as feedbackStore from '../db/feedbackStore.js';
import type { Database } from '../types/database.js';
import type { AnalysisQueue } from '../types/jobs.js';

// The queue lives in memory, so after a restart anything left RECEIVED or ANALYZING would never
// finish. ANALYZING items were interrupted mid-call; they go back to RECEIVED and run again.
export const resumePendingAnalyses = (
  database: Database,
  queue: Pick<AnalysisQueue, 'enqueue'>,
): number => {
  feedbackStore.resetInterrupted(database);
  const pendingIds = feedbackStore.findIdsByStatus(database, 'RECEIVED');
  pendingIds.forEach(queue.enqueue);
  return pendingIds.length;
};

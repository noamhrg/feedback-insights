import type { Database } from './database.js';
import type { AnalysisQueue } from './jobs.js';

export type FeedbackActionContext = { database: Database; queue: AnalysisQueue };

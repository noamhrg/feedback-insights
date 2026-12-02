import BetterSqlite3 from 'better-sqlite3';
import { FEEDBACK_STATUSES } from '../constants/feedbackStatuses.js';
import type { Database } from '../types/database.js';

const BUSY_TIMEOUT_MS = 5000;

const allowedStatuses = FEEDBACK_STATUSES.map((status) => `'${status}'`).join(', ');

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS feedback (
    id              TEXT PRIMARY KEY,
    content         TEXT NOT NULL,
    content_hash    TEXT NOT NULL UNIQUE,
    status          TEXT NOT NULL CHECK (status IN (${allowedStatuses})),
    attempts        INTEGER NOT NULL DEFAULT 0,
    last_error      TEXT,
    raw_ai_response TEXT,
    analysis_json   TEXT,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS feedback_status_created_at_index ON feedback (status, created_at);
  CREATE INDEX IF NOT EXISTS feedback_created_at_index ON feedback (created_at);
`;

export const openDatabase = (path: string): Database => {
  const database = new BetterSqlite3(path);
  database.pragma('journal_mode = WAL');
  database.pragma(`busy_timeout = ${BUSY_TIMEOUT_MS}`);
  database.exec(SCHEMA);
  return database;
};

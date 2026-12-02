import { sql } from './sql.js';

// Every status change is a single conditional UPDATE (`WHERE status = <expected>`), so a
// transition either happens atomically or not at all. Together they form the state machine:
// RECEIVED → ANALYZING → DONE | FAILED, and FAILED → RECEIVED on retry.
export const feedbackQueries = {
  insertUnlessDuplicate: sql`
    INSERT INTO feedback (id, content, content_hash, status, created_at, updated_at)
    VALUES (@id, @content, @contentHash, 'RECEIVED', @now, @now)
    ON CONFLICT (content_hash) DO NOTHING
    RETURNING *`,

  selectByHash: sql`SELECT * FROM feedback WHERE content_hash = @contentHash`,

  selectById: sql`SELECT * FROM feedback WHERE id = @id`,

  // Filtered and unfiltered pages are separate queries on purpose: a combined
  // `WHERE @status IS NULL OR status = @status` stops SQLite from using the status index.
  selectPage: sql`
    SELECT * FROM feedback
    ORDER BY created_at DESC, rowid DESC
    LIMIT @limit OFFSET @offset`,

  selectPageByStatus: sql`
    SELECT * FROM feedback
    WHERE status = @status
    ORDER BY created_at DESC, rowid DESC
    LIMIT @limit OFFSET @offset`,

  selectIdsByStatus: sql`SELECT id FROM feedback WHERE status = @status ORDER BY created_at`,

  markAnalyzing: sql`
    UPDATE feedback SET status = 'ANALYZING', attempts = attempts + 1, updated_at = @now
    WHERE id = @id AND status = 'RECEIVED'
    RETURNING *`,

  markDone: sql`
    UPDATE feedback
    SET status = 'DONE', raw_ai_response = @rawResponse, analysis_json = @analysisJson,
        last_error = NULL, updated_at = @now
    WHERE id = @id AND status = 'ANALYZING'`,

  markFailed: sql`
    UPDATE feedback
    SET status = 'FAILED', last_error = @error, raw_ai_response = @rawResponse, updated_at = @now
    WHERE id = @id AND status = 'ANALYZING'`,

  markReceivedForRetry: sql`
    UPDATE feedback SET status = 'RECEIVED', last_error = NULL, updated_at = @now
    WHERE id = @id AND status = 'FAILED'`,

  markInterruptedAsReceived: sql`
    UPDATE feedback SET status = 'RECEIVED', updated_at = @now
    WHERE status = 'ANALYZING'`,
} as const;

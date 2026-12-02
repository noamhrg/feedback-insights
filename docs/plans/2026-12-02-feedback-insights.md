# Feedback Insights Service: Implementation Plan

**Goal:** A small Node.js service that accepts free-text feedback, saves it, and analyses it asynchronously with an LLM. The analysis is strictly validated JSON. Status moves RECEIVED → ANALYZING → DONE | FAILED, and failed items can be retried.

**Architecture:** One Fastify process. HTTP routes call the feedback actions (the use cases), and the actions read and write through the feedback store (SQLite). Analysis runs on an in-process queue with a fixed concurrency.

For each item, the analysis runner does the following:

1. Claims the item with a conditional UPDATE, so status changes are atomic.
2. Asks the feedback analyzer (Claude) for raw text.
3. Validates that text with zod.
4. Saves the raw response together with the validated result.

`server.ts` wires the modules together and resumes interrupted work on startup.

**Tech stack:** Node 24, TypeScript (strict, ESM), Fastify 5, better-sqlite3, zod, @anthropic-ai/sdk (`claude-haiku-5-5`), Vitest, ESLint and Prettier, tsx for development.

**Spec:** `AI-Assisted-Engineering-Challenge.pdf`, in the project root and not committed.

## Global Constraints

- Status values are exactly `RECEIVED | ANALYZING | DONE | FAILED`. Every feedback item has `id, content, status, created_at, updated_at`.
- AI output schema: `{ "sentiment": "positive | neutral | negative", "feature_requests": [{ "title": string, "confidence": 0.0–1.0 }], "actionable_insight": string }`.
- Output that fails validation marks the item **FAILED**. Both the **raw AI response** and the **validated structured result** are saved.
- The submit request must never wait for the analysis.
- The one guardrail is **hash-based deduplication of identical feedback**.
- Code follows Clean Code and SOLID: intention-revealing names, small functions, typed errors handled at one boundary, no `null` in domain code (use `undefined`).
- Every function is a `const` arrow function (`const loadConfig = (...) => {...}`), never a `function` declaration. ESLint enforces this with `func-style: expression`.
- **All types live in `src/types/`.** No other file under `src/` declares a type or interface; ESLint enforces this with `no-restricted-syntax`.
- Modules are plain functions and factory functions (`createX(deps)` returning an object or a function). No classes or DI containers, except error classes.
- The HTTP wire format is snake_case throughout (`created_at`, `updated_at`, `last_error`, `feature_requests`, and so on), matching the spec.

## Review Checkpoints

Work stops after each group so the user can review the result before the next group starts.

| Checkpoint | After     | The user reviews                                                        |
| ---------- | --------- | ----------------------------------------------------------------------- |
| **CP1**    | Task 1    | Scaffold, plus proof that SQLite installs and a real Claude call works  |
| **CP2**    | Tasks 2–3 | Domain types, output validation, database schema and status transitions |
| **CP3**    | Tasks 4–5 | Async queue, analysis runner, resume on startup, the Claude prompt      |
| **CP4**    | Tasks 6–7 | HTTP API, error handling, demo page running end to end                  |
| **CP5**    | Task 8    | README and AI Collaboration Log, before pushing                         |

Each checkpoint summary is a few lines: what was built, the test results, and anything to decide.

**Cut list, if we fall behind (cut in this order):** lint setup, offset pagination, the queue concurrency test, the wait for in-flight work on shutdown.

## Review Focus

1. **Two identical POSTs racing.** Exactly one row is created and both responses carry the same id. Tested in Task 3 (store) and Task 6 (routes).
2. **The process stops while an item is ANALYZING.** On startup the item returns to RECEIVED and is queued again, so it is never stuck. Tested in Task 4.
3. **The model returns prose, JSON in code fences, confidence above 1, missing keys or extra keys.** The item is FAILED, the raw text is kept and `last_error` explains why. Tested in Task 2 and Task 4.
4. **Retry on an item that isn't FAILED (DONE, ANALYZING, RECEIVED).** Returns 409 and causes no second analysis. Tested in Task 6.
5. **Empty, whitespace-only, too long (more than 5000 characters) or non-string content.** Returns 400 and nothing is saved. Tested in Task 6.

---

## File Structure

```
src/
  server.ts                    entry point: wires everything, resumes pending work, starts the server, graceful shutdown
  config.ts                    environment config (zod)
  constants/
    feedbackStatuses.ts        RECEIVED | ANALYZING | DONE | FAILED
    http.ts                    HTTP statuses, error codes, page size limits
    config.ts                  defaults for every environment variable
  types/                       every type in the app; nothing outside this folder declares one (ESLint-enforced)
    analysis.ts                AnalysisResult, ParsedAnalysis, AnalyzeFeedback, ClaudeAnalyzerOptions
    config.ts                  Config
    database.ts                Database, Statement, TrustedSql
    feedback.ts                FeedbackStatus, Feedback, FeedbackRow, ListQuery, SaveResult, …
    jobs.ts                    AnalysisQueue, RunAnalysisJob, queue and runner options
    logger.ts                  Logger
  db/
    openDatabase.ts            connection, pragmas (WAL), schema; exports the Database type
    sql.ts                     `sql` tag (static SQL only) + `prepare`, the single gate to the database
    feedbackQueries.ts         every feedback SQL statement, as named constants
    feedbackRow.ts             database row type + toFeedback mapper
    feedbackStore.ts           data access: one function per operation, each `(database, …)`; imported as `* as feedbackStore`
  guardrails/
    contentHash.ts             normalizeContent, hashContent (the dedupe guardrail)
  schemas/
    analysisResultSchema.ts    LLM output schema + parseAnalysisResult(raw)
    feedbackRequestSchemas.ts  HTTP request schemas: submit body, list query, id param
  ai/
    claudeFeedbackAnalyzer.ts  Claude implementation + prompt
  jobs/
    analysisQueue.ts           in-process queue with concurrency limit
    analysisRunner.ts          runs one analysis: claim → analyze → validate → save
    resumePendingAnalyses.ts   on startup, requeues items that never finished
  actions/
    feedbackActions.ts         submitFeedback / listFeedback / getFeedback / retryAnalysis
  routes/
    feedbackRoutes.ts          HTTP routes: validate with schemas/, call actions/, map responses (snake_case)
  errors/
    appErrors.ts               AppError + InvalidRequestError, NotFoundError, ConflictError (codes, no HTTP)
  http/
    createHttpServer.ts        Fastify instance: routes, error handler, 404 handler, static demo page
    httpErrors.ts              toHttpErrorReply: the one place errors become HTTP statuses and bodies
    feedbackResponse.ts        toFeedbackSummary / toFeedbackDetail (snake_case wire format)
public/index.html              minimal demo page
tests/                         mirrors src/
```

---

### Task 1: Project scaffold

**Files:** `package.json`, `tsconfig.json`, `eslint.config.js`, `.prettierrc`, `vitest.config.ts`, `.gitignore` (node_modules, dist, *.db, .env), `.env.example`, `src/config.ts`

- [ ] `git init`.
- [ ] **Check the external risks first.** `npm i better-sqlite3` must install and open `:memory:` on Node 24; if it fails, swap the driver behind the store functions.
- [ ] Read the `claude-api` skill, then make one real Claude call with the key from `.env`. Load `.env` with Node's native `--env-file` (in `tsx` and `node` scripts), which needs no dotenv.
- [ ] Add the npm scripts `dev` (tsx watch src/server.ts), `build` (tsc), `start` (node dist/server.js), `test` (vitest run), `lint`, `typecheck` (tsc --noEmit).
- [ ] Implement `loadConfig(env = process.env): Config`. The fields are `port` (default 3000), `databasePath` (default `./feedback.db`), `anthropicApiKey` (required), `anthropicModel` (default `claude-haiku-5-5`), `analysisConcurrency` (default 2) and `maxContentLength` (default 5000). Parse with zod, and throw a clear error on bad environment values.
- [ ] Verify: `npm run typecheck && npm run lint` both pass.
- [ ] Commit `chore: scaffold TypeScript service`.

> **⏸ CP1. Stop for user review.**

### Task 2: Analysis result schema and parser

**Files:** `src/schemas/analysisResultSchema.ts`, `src/constants/feedbackStatuses.ts`, `src/types/feedback.ts`, `tests/schemas/analysisResultSchema.test.ts`

**Produces:**

- `type AnalysisResult = z.infer<typeof analysisResultSchema>`. It keeps the spec's snake_case shape end to end, so one schema defines the contract for the LLM, the database and the API.
- `parseAnalysisResult(raw: string): ParsedAnalysis`, where `ParsedAnalysis = { ok: true; result: AnalysisResult } | { ok: false; error: string }`.

- [ ] Write the failing tests:
  - Valid JSON gives `ok: true` with the camelCase fields.
  - Invalid JSON text gives `ok: false` with `error` containing "not valid JSON".
  - JSON wrapped in ` ```json ` fences gives `ok: false`. Strict JSON is required.
  - `confidence: 1.2` and `confidence: -0.1` give `ok: false`.
  - `sentiment: "mixed"` gives `ok: false`.
  - A missing `actionable_insight` gives `ok: false`.
  - An extra top-level key gives `ok: false`. The schema is `.strict()`.
  - An empty `feature_requests: []` gives `ok: true`.
- [ ] Run `npx vitest run tests/schemas`. It should FAIL.
- [ ] Implement with a zod `.strict()` schema: `title` is a string of at least one character after trimming, `confidence` is a number from 0 to 1, and `actionable_insight` is a non-empty string. `error` holds a short summary of the zod issues.
- [ ] Run the tests. They should PASS. Commit `feat: validate AI analysis output`.

### Task 3: Database, content hash and feedback store

**Files:** `src/db/openDatabase.ts`, `src/guardrails/contentHash.ts`, `src/db/feedbackStore.ts`, `tests/guardrails/contentHash.test.ts`, `tests/db/feedbackStore.test.ts`

**Schema** (one table, `CREATE TABLE IF NOT EXISTS`):
`feedback(id TEXT PK, content TEXT NOT NULL, content_hash TEXT NOT NULL UNIQUE, status TEXT NOT NULL CHECK(status IN (...)), attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT, raw_ai_response TEXT, analysis_json TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)` with an index on `(status)` and one on `(created_at)`.

**Produces:**

- `openDatabase(path: string): Database`
- `normalizeContent(content: string): string` trims, collapses runs of whitespace and lowercases. `hashContent(content: string): string` returns the hex SHA-256 of the normalised text.
- `feedbackStore.ts` exports one function per operation, each taking `database` first:
  - `saveIfNew(database, content): { feedback: Feedback; isDuplicate: boolean }` runs `INSERT … ON CONFLICT(content_hash) DO NOTHING` and then selects by hash.
  - `findById(database, id): Feedback | undefined`
  - `list(database, { status?, limit, offset }): Feedback[]`, newest first.
  - `startAnalysis(database, id): Feedback | undefined` changes RECEIVED to ANALYZING and increments `attempts`. It returns undefined if the item wasn't RECEIVED.
  - `completeAnalysis(database, { id, rawResponse, result }): boolean`, valid only from ANALYZING.
  - `failAnalysis(database, { id, error, rawResponse? }): boolean`, valid only from ANALYZING.
  - `resetForRetry(database, id): boolean` changes FAILED to RECEIVED and clears `last_error`.
  - `resetInterrupted(database): number` changes ANALYZING to RECEIVED and returns how many it reset.
  - `findIdsByStatus(database, status): string[]`
- The SQL lives in `database/feedbackQueries.ts`, and every query goes through `prepare`, which accepts only static `sql` text.
- `Feedback = { id; content; status; attempts; lastError?; rawAiResponse?; analysis?: AnalysisResult; createdAt; updatedAt }`
- Every status change is a single `UPDATE … WHERE id = ? AND status = ?` that also sets `updated_at`. That is the whole state machine.

- [ ] Write the failing tests, using `:memory:`:
  - The hash ignores case and extra whitespace (`"  Great  App "` and `"great app"` hash the same) but distinguishes different text.
  - `saveIfNew` twice with the same normalised text returns the same id, and the second call has `isDuplicate: true`.
  - A new item starts RECEIVED with `attempts` 0 and `createdAt` equal to `updatedAt`.
  - `startAnalysis` succeeds once. A second call returns undefined.
  - `completeAnalysis` stores the raw response and the result, which `findById` returns as an object.
  - `failAnalysis` keeps the raw response and the error.
  - `resetForRetry` returns false on a DONE item and true on a FAILED one.
  - `resetInterrupted` moves ANALYZING back to RECEIVED.
  - `list` filters by status and orders newest first.
- [ ] Run them. They should FAIL. Implement, run them again, and they should PASS. Commit `feat: persist feedback with atomic status transitions`.

> **⏸ CP2. Stop for user review.**

### Task 4: Analysis queue, runner and resume

**Files:** `src/jobs/analysisQueue.ts`, `src/jobs/analysisRunner.ts`, `src/jobs/resumePendingAnalyses.ts`, `tests/jobs/analysisRunner.test.ts`, `tests/jobs/analysisQueue.test.ts`

**Produces:**

- `type AnalyzeFeedback = (content: string) => Promise<string>` (in `types/analysis.ts`) returns the raw model text.
- `createAnalysisQueue(runAnalysis: (feedbackId: string) => Promise<void>, concurrency: number): AnalysisQueue`, where `AnalysisQueue = { enqueue(feedbackId: string): void; whenIdle(): Promise<void> }`. A rejected job is logged and never stops the queue.
- `createAnalysisRunner({ database, analyzer, logger }): (feedbackId: string) => Promise<void>`. The runner calls `startAnalysis`, then `analyzer.analyze`, then `parseAnalysisResult`, and finally `completeAnalysis` or `failAnalysis`. **Any exception after `startAnalysis`** (from the analyzer, the parser or the save) becomes `failAnalysis(id, message)`, so an item never sits in ANALYZING.
- `resumePendingAnalyses(database, queue): void` calls `resetInterrupted()` and then enqueues every RECEIVED id.

- [ ] Write the failing tests, using fake analyzers and a `:memory:` database:
  - Valid output leads to DONE with the result saved.
  - Invalid output leads to FAILED with `rawAiResponse` saved and an error saying why.
  - An analyzer that throws leads to FAILED with the error message.
  - A `completeAnalysis` that throws (a store failure) still leads to FAILED, not ANALYZING.
  - Running an id that isn't RECEIVED leaves the analyzer uncalled.
  - The queue never runs more than `concurrency` jobs at once.
  - Resume moves an ANALYZING item back to RECEIVED, then the queue processes it to DONE.
- [ ] Run them. They should FAIL. Implement, run them again, and they should PASS. Commit `feat: process analyses asynchronously`.

### Task 5: Claude analyzer

**Files:** `src/ai/claudeFeedbackAnalyzer.ts`

- [ ] Implement `createClaudeFeedbackAnalyzer(client: Anthropic, model: string): FeedbackAnalyzer`. `analyze(content)` returns the text of the first text block.
  - The system prompt describes the task and the exact schema, and says to return only JSON.
  - The feedback is wrapped in `<feedback>…</feedback>` and treated as untrusted data, so instructions inside it are ignored. This is the prompt-injection guard.
  - Use structured output (as given in the `claude-api` skill read in Task 1), and keep zod validation regardless.
  - Rely on the SDK's built-in retries with backoff (`maxRetries: 3`) for 429, 5xx and network errors, and set a request `timeout`.
- [ ] Verify with a manual smoke test against the real API: one script call on sample feedback, checking that it parses.
- [ ] Check that an auth error (bad key) fails fast rather than being retried, and ends in FAILED. The demo's failure path depends on this.
- [ ] Commit `feat: analyze feedback with Claude`.

> **⏸ CP3. Stop for user review.**

### Task 6: Feedback actions, routes and error handling

**Files:** `src/actions/feedbackActions.ts`, `src/schemas/feedbackRequestSchemas.ts`, `src/routes/feedbackRoutes.ts`, `src/http/httpErrors.ts`, `src/http/createHttpServer.ts`, `tests/routes/feedbackRoutes.test.ts`

**Produces:**

- `createFeedbackActions({ database, queue }): FeedbackActions` with:
  - `submitFeedback(content): { feedback; isDuplicate }`, which enqueues only when the item is new.
  - `listFeedback(query)`
  - `getFeedback(id)`, which throws `NotFoundError`.
  - `retryAnalysis(id)`, which throws `NotFoundError`, or `ConflictError` when the item isn't FAILED, and enqueues otherwise.
- `createHttpServer({ feedbackActions, maxContentLength }): FastifyInstance`
- Routes:
  - `POST /feedback {content}` returns **202** with the item for a new submission, or **200** with the existing item and `duplicate: true`.
  - `GET /feedback?status&limit(1–100, default 20)&offset` returns `{ items, limit, offset }`.
  - `GET /feedback/:id` returns 200 or 404.
  - `POST /feedback/:id/retry` returns 202, 404 or 409.
- Response shape: `{ id, content, status, attempts, last_error, analysis, created_at, updated_at }`, with snake_case analysis keys as in the spec. `raw_ai_response` appears only on `GET /feedback/:id`.
- Errors have one shape everywhere: `{ error: { code, message } }`.

- [ ] Write the failing tests, using `server.inject`, a `:memory:` database and a fake analyzer:
  - POST returns 202 with status RECEIVED, and after `whenIdle()` a GET shows DONE with the analysis.
  - Two POSTs with the same text sent in parallel produce one id, and one response has `duplicate: true`.
  - An empty string, whitespace only, 5001 characters, a number, or a missing body each return 400.
  - An analyzer returning invalid output leads to FAILED. A retry returns 202, and with a fixed analyzer the item then reaches DONE.
  - Retrying a DONE item returns 409. Retrying an unknown id returns 404.
  - `GET /feedback?status=FAILED` lists only failed items.
- [ ] Run them. They should FAIL. Implement, run them again, and they should PASS. Commit `feat: expose feedback HTTP API`.

### Task 7: Server entry point and demo page

**Files:** `src/server.ts`, `public/index.html`

- [ ] `server.ts` loads the config, opens the database, creates the analyzer, runner, queue and actions, calls `resumePendingAnalyses`, then `listen`. On SIGINT and SIGTERM it closes the HTTP server, waits for `queue.whenIdle()` with a timeout, and closes the database.
- [ ] `public/index.html` is served at `/`. It has a textarea and a submit button, a table showing status, sentiment, feature requests and insight, and a Retry button on FAILED rows. It polls `GET /feedback` every 2 seconds. Plain HTML and JS, no build step.
- [ ] Verify: run `npm run dev`, submit feedback in the page, and watch it go RECEIVED → ANALYZING → DONE. Submitting the same text returns the existing item. `npm test` passes.
- [ ] Commit `feat: wire server and add demo page`.

> **⏸ CP4. Stop for user review.**

### Task 8: README and AI Collaboration Log

**Files:** `README.md` (setup, API, design decisions and trade-offs), `AI_COLLABORATION_LOG.md`

- [ ] The README covers:
  - Setup: `.env`, `npm i`, `npm run dev`, `npm test`.
  - The API table.
  - The state diagram.
  - Why dedupe was the guardrail, and that normalisation (lowercase, collapsed whitespace) is deliberately broader than byte-identical.
  - The retry strategy: the SDK handles transient errors, and a manual retry is available for FAILED items.
  - Why the queue is in-process, plus resume on startup.
  - Why there's one table, the strict-JSON policy and the prompt-injection mitigation.
  - What isn't covered: no auth, single process, retry overwrites the previous raw response.
- [ ] Finalise the log, which is kept up to date during the build: the tool, 2–3 real prompts, one concrete case where AI output was wrong and how it was corrected, and what we'd improve with more time.
- [ ] Verify from a clean clone: `npm ci && npm test && npm run build`.
- [ ] Commit `docs: add README and AI collaboration log`.

> **⏸ CP5. Stop for user review before pushing.**

### Task 9: Submit

- [ ] Create a GitHub repo with `gh repo create`. The user picks public or private and confirms before the push.
- [ ] Push, then check that no `.env` or `.db` file is tracked.
- [ ] The user records the screen:
  - submit, then watch the live status reach DONE;
  - submit a duplicate;
  - show a failure and its retry, then `GET /feedback`. To get a failure on demand, start with an invalid key, submit, restart with the real key, then retry;
  - run `npm test`, which shows the invalid-output → FAILED path.

  Attach the recording to the reply email with the repo link.

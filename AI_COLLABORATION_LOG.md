# AI Collaboration Log

> Running log, kept during the build and condensed at the end.

## Tool

- **Claude Code** (Claude Opus 5.5) in the desktop app, running as an agent in the repo: it planned, wrote code, ran tests and committed.

## Running notes

### Planning (10:30–10:45)

- **Prompt:** the brief PDF and the recruiter email were pasted in, with an instruction to plan with the `writing-plans` skill and discuss key questions briefly instead of running a full brainstorm.
- **Steering:** before the brief arrived, the AI offered to scaffold a starter project with a pre-chosen stack. I stopped it, because the brief would probably dictate the stack. That avoided rework.
- **Steering:** I required Uncle Bob's Clean Code and SOLID as the coding standard, and added review checkpoints after each logical group of work so I review execution rather than accept it whole.
- **Steering:** the AI's first plan reached for enterprise patterns: constructor injection and textbook names like `feedbackRepository`, `feedbackService` and `analysisWorker`. I had it drop constructor injection in favour of plain factory functions, and rename files after what they actually do (`feedbackStore`, `feedbackActions`, `analysisRunner`, `resumePendingAnalyses`).
- **Steering:** I questioned the Fastify-over-Express choice and had the AI justify it (built-in `inject()` for tests, pino logging, a central async error handler) before keeping it.
- **Decisions I made when the AI asked:** Anthropic Claude for analysis, SQLite, hash-based dedupe as the guardrail, a minimal HTML page for the demo recording.
- **AI was wrong (caught in review):** the first plan
  - returned `createdAt`/`updatedAt` in the API although the spec names `created_at`/`updated_at`, and mixed camelCase with snake_case analysis keys;
  - left out the screen-recording and GitHub-submission steps;
  - planned to commit a plan file containing local-only process notes.

  All three were fixed in the plan before any code was written: snake_case throughout the wire format, a Submit task, and a cleaned-up plan.

### Scaffold (Task 1)

- **Steering:** after reviewing the scaffold I required `const` arrow functions everywhere. The AI had written `function` declarations. Rather than relying on the AI to remember, I had the rule enforced in ESLint (`func-style: expression`), so any later AI-generated code that breaks it fails lint.

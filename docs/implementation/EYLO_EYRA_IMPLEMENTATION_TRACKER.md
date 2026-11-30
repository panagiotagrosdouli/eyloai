# EYLO 3.0 and EYRA 2.0 implementation tracker

This tracker records implementation and evidence visible in the repository. “Implemented” means code and relevant tests exist; it does not mean staging or production verification. The next session should inspect the current branch and GitHub review/CI state before advancing a status.

## Verified batches

| Batch | Status | Evidence |
| --- | --- | --- |
| Account ownership hardening in EYRA history, Meetings, and Learn | Merged to `main` | PR #689, commit `970c4f4`; owner-bound requests and regression tests are in source. |
| Deterministic Greek/Greeklish reply guidance | Implementation and CI verified; PR open | PR #690; local `npm run check`, production audit, and three GitHub workflows passed. No review submissions or inline threads were present at the last check. No staging/production verification. |
| Greeklish and multilingual scholarly retrieval intent | Implementation and PR CI verified | PR #692; added deterministic multi-intent planner, Greeklish/Greek scholarly cues, conservative query expansions, and regression tests. Full local `npm run check` and GitHub Product quality, EYLO Quality Gate, and Build passed; no staging/provider live retrieval claim. |
| Intent-scoped EYRA tool routing | Implementation and CI verified; PR open | PR #693 (stacked on #692); clear workspace requests receive a narrowed allowlisted tool set; ambiguous prompts retain model selection. Unadvertised tool calls are rejected before execution. Full local `npm run check` and GitHub Product quality workflow passed. No review submissions or inline threads; no staging/production verification. |
| Claim-level review for research-gap hypotheses | Implementation verified locally; PR CI running | PR #694 (stacked on #693); gap hypotheses now enter the skeptical abstract-review pass and survive only when a cited source ID and verbatim abstract excerpt pass deterministic checks. Missing or failed review removes gap hypotheses. Full local check passed; no staging or live provider verification. |
| Atomic team invitation acceptance | Implementation and disposable-PostgreSQL CI verified; PR open | PR #695 (stacked on #694); one authenticated RPC locks and validates the invite, creates membership, consumes the invite through the existing trigger, and returns a persistence receipt. Replays are idempotent, including redundant invitations to existing members. Product quality and EYRA schema preflight passed on the PR commit. No staging/production verification. |
| Atomic recurring task and habit completion | Implemented locally; PR pending | New RPC locks the current owner-scoped task, checks its optimistic version, marks it done, and materializes the next daily/weekly/monthly occurrence in the same transaction. Life, Study Planner, and Habits now use the shared helper and verify both receipts. CI SQL replay pending; no local Docker. |

## Master specification status

| Priority | Area | Status at last source inspection | Next concrete work |
| --- | --- | --- | --- |
| 1 | Semantic and multi-intent routing | Partial. Retrieval routing is keyword based; this batch adds bounded English, Greek, and Greeklish rules. No validated model classifier contract yet. | Add structured classification to the provider/orchestration boundary without granting permissions from model output. |
| 2 | Tool selection and orchestration | Partial. `server/eyra-tool-routing.mjs` now narrows clear multi-intent requests to a subset of registered tools and preserves model fallback for ambiguous requests; the API rejects calls outside the advertised subset. Bounded rounds, receipts, and durable run checks also exist. | Add model-classifier schemas, explicit per-tool budgets, and execution-status coverage. |
| 3 | Greek and Greeklish scientific search | Partial. Greek-script rules existed; this batch adds Greeklish cues and conservative English query expansions. | Expand evaluated spelling variants and measure multilingual retrieval on a fixed judged corpus. |
| 4 | Deep Research and multi-stage evidence retrieval | Partial. `src/lib/eyra-engine.js`, retrieval adapters, provenance, evidence budgets, and claim review exist. Candidate research gaps now share the excerpt verification gate. | Validate deduplication, source quality, contradiction reporting, and citation-to-passage support end to end. |
| 5 | Scientific claim verification | Partial. Findings, trends, and now research-gap hypotheses are filtered by citation bounds and skeptical abstract review; exact excerpts are checked locally. | Consolidate verification across discovery and chat; add claim-level source passage and retraction checks where providers support them. |
| 6 | Privacy-preserving long-term memory | Not verified as implemented. Conversation history and in-request context exist; no account-isolated pgvector memory schema was found in the inspected migrations. | Specify consent, retention, editing, deletion, provenance, RLS, and retrieval before adding storage. |
| 7 | Specialized agent framework | Partial. Durable run/action ledger and shared tool executor exist. | Add schema-validated capabilities and context/permission budgets for named specialist workflows. |
| 8 | EYRA integration across EYLO | Partial. A subset of project, notes, tasks, calendar, learning, funding, researcher, and Library reads/writes is exposed. | Inventory modules against actual APIs and add tools only where authorization and persistence receipts are testable. |
| 9 | Atomic team invitation and membership | Partial. Invite acceptance is now one authenticated database transaction with explicit recipient/issuer checks, row locking, membership uniqueness, idempotent receipt, and no duplicate member insertion. | Validate the additive RPC and replay behavior in the disposable PostgreSQL CI runner; then inspect invite concurrency and other membership transitions. |
| 10 | Atomic recurring tasks and habits | Partial. Task completion plus next-occurrence creation now uses an authenticated, locked database transaction; the recurrence unique index handles concurrent duplicate scheduling and retries return the same occurrence. | Verify daily, weekly, monthly, optimistic-concurrency, and replay behavior in disposable PostgreSQL CI; review cancellation and multi-tab UI flows. |
| 11 | Notifications and monitoring persistence | Partial. Monitoring and scheduled-work infrastructure exists in migrations and APIs. | Verify delivery receipts, deduplication, consent, scheduler availability, and retry semantics. |
| 12 | Research project workflows | Partial. Project tools and research proposal workflows exist. | Verify end-to-end source linking, project ownership, persistence receipts, retry, and rollback behavior. |
| 13 | Academic Tutor and personalized learning | Partial. Learn, course, lesson, quiz, flashcard, and progress flows exist. | Add evidence-based assessment and measured adaptive tutoring without claiming unassessed mastery. |
| 14 | Document intelligence and knowledge graph | Partial. Private file search and research knowledge graph modules exist. | Verify extraction provenance, page citations, semantic indexing, prompt-injection boundaries, and account isolation. |
| 15 | Remaining EYLO 3.0 requirements | Not yet audited comprehensively. | Continue from priorities 9–14 and map every master-prompt capability to source, tests, and infrastructure state. |

## Verification boundaries

- Local tests/builds are local verification only.
- GitHub Actions results apply to the commit and workflows shown on the linked PR.
- No production database or paid provider configuration was changed for these batches.
- A feature remains partial where its end-to-end infrastructure, privacy controls, or production behavior has not been verified.

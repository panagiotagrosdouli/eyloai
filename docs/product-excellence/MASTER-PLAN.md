# EYLO Ultimate — Product Excellence

Status: proposed, not a release certification. 2026-12-22.

## Product direction
EYLO is a research, learning and productivity workspace. EYRA is its shared intelligence layer. Proposed navigation groups: Research, Learn, Write, Studio, Data, Workspace, Discover. Validate grouping against the existing product registry before changing routes; preserve existing URLs and user data.

## Delivery sequence
| Priority | Deliverable | Acceptance evidence |
|---|---|---|
| P0 | Reconcile existing 77-product inventory and integration baseline | Every entry mapped to route, owner, API, persistence, tests and known gaps |
| P0 | Hosted staging and security | Authorized isolated environment; cross-user denial tests, migration checks, secret isolation, rollback rehearsal |
| P1 | EYRA orchestration | Explicit provider selection, streaming, cancellation, tool permissions, citations, cost limits and failure handling |
| P1 | Research vertical slice | Discover source, save to project, inspect evidence, draft with citations, export and reopen |
| P1 | Shared design system | Accessible keyboard navigation, responsive layouts, consistent loading/empty/error states, Greek and English localization |
| P2 | Remaining product groups | Prioritize by observed user needs and complete vertical slices |
| P2 | Closed beta | Consented user testing, measured task completion, defect triage |
| P3 | Public release | All applicable release gates passed; explicit owner approval |

## Architecture guardrails
Retain React/Vite, Supabase and Vercel unless evidence supports a change. Reuse shared project and evidence identifiers. Enforce authorization server-side and through RLS; never expose service credentials. Preserve explicit Ollama/OpenAI selection and avoid silent paid fallback. Require confirmation for consequential agent actions. Treat retrieved documents as untrusted input. Distinguish source relevance from scientific claim support.

## Product quality contract
For each product record: route, intended user task, dependencies, data ownership, implementation status, evidence links, known gaps, and release decision. Use statuses unverified, partial, verified-local, verified-staging, released. A passing unit test alone does not establish hosted readiness. Require real persistence where applicable, negative authorization tests, error recovery, accessibility, localization, and end-to-end acceptance. Record justified not-applicable criteria.

## Metrics
Measure task completion, time to first useful result, citation validity, p95 latency, error rate, cost per successful AI task and retention. Establish baselines before setting numeric targets. Avoid collecting raw research content in telemetry by default.

## Immediate backlog
1. Confirm current integration HEAD and CI, including changes after PR #1433.
2. Reconcile existing release documentation and product registry; do not create a competing source of truth.
3. Identify the smallest failing or unverified research workflow and repair it with regression tests.
4. Obtain authorization for isolated staging and real-provider acceptance; do not use production secrets.
5. Validate proposed navigation with users before migrating routes.

## Release decision
NO-GO until hosted acceptance and required security evidence are available. PR #1433 reports 3254 passing unit tests, zero failures, one skipped, plus successful typecheck, lint and build. These are historical PR claims, not independently rerun evidence. No production deployment or merge is authorized by this document.

## References
- [Scientific Claim Inspector PR](https://github.com/panagiotagrosdouli/eyloai/pull/1433)
- Existing repository architecture, product registry and release documentation remain authoritative until reconciled.

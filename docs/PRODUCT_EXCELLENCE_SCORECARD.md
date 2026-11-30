# Product Excellence Scorecard

This scorecard follows the requested weighting. A numeric score is withheld until the named measurements are available. Unknown is not zero and is not evidence of success.

| Dimension | Weight | Baseline / method | Acceptance evidence | Current result |
|---|---:|---|---|---|
| Scientific reliability | 20% | README trust model and `docs/DISCOVERY_EVALUATION.md` reviewed; human-judged relevance and citation traceability not measured here | Frozen, independently judged set; source-link checks; transparent uncertainty | Unknown |
| AI quality | 15% | README reports server-side OpenAI Responses API; no human benchmark run | Versioned tasks, blinded human ratings, schema and refusal regression results | Unknown |
| Research workflow usefulness | 15% | README describes discovery, saved evidence, projects, Data Lab, graph, and funding workflow | End-to-end task completion and user research | Unknown |
| Security and privacy | 15% | Partial source review: discovery quota, same-origin CORS handling, bounded provider body reads, Supabase host validation, EYRA auth boundary imports | Route/RLS authorization matrix, user-isolation tests, dependency and secret review | Incomplete; no score |
| UI/UX and accessibility | 10% | Not measured | Keyboard, screen-reader, responsive, contrast, and task usability assessment | Unknown |
| Performance and reliability | 10% | Not measured | Reproducible p50/p95, error/partial-source rate, build budgets, recovery evidence | Unknown |
| Architecture and maintainability | 5% | Package scripts indicate import/type/lint checks; not executed | Full subsystem map, maintainability review, successful static checks | Incomplete; no score |
| Testing and operational readiness | 5% | `package.json` documents check and browser scripts; no checks executed | Passing CI-equivalent checks, runbook and rollback evidence | Incomplete; no score |
| Commercial and institutional readiness | 5% | README says billing early access pending configuration; institutional readiness not assessed | Secure entitlement verification, privacy/legal review, support and recovery readiness | Incomplete; no score |

## Measurement record

- Snapshot date: 2026-11-30 (Europe/Athens session date).
- Evidence reviewed: repository README, package scripts, discovery proxy and selected server/lib modules via GitHub API.
- No live deployment probe, human evaluation, CI run, mobile test, accessibility audit, or production configuration inspection was performed.
- Aggregate score: **not calculated** because most required dimensions lack measured results.

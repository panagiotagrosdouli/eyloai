# EYLO AI master roadmap

**Updated:** 2026-12-01
**Baseline:** `main` at `5bab7685b319b1eb6a1019ddf81d0e7c7be6b976`
**Status vocabulary:** Pending · In progress · Implemented · Verified · Blocked

This roadmap sequences the transformation around evidence, private research data, and safe releases. Existing code and prior documentation are substantial; a feature is not marked verified solely because its source path exists. For the current prioritized audit register, see [TECHNICAL_AUDIT.md](./TECHNICAL_AUDIT.md).

## Immediate priorities

| Priority | Work | Status | Exit condition |
| --- | --- | --- | --- |
| 1 | Establish reproducible code and hosted baselines | In progress | Local validation recorded at a named commit; current deployment identity and capability state recorded; results distinguish source, CI, staging, and production evidence. |
| 2 | Resolve migration-history understanding without production mutation | Blocked | Exact applied SQL/version mapping reviewed and legacy replay-order hazard validated on disposable approved staging. |
| 3 | Verify user isolation and durable research workflows on approved staging | Blocked | Synthetic two-account read/write/delete tests, save/reload/export, and account-revocation results recorded. |
| 4 | Independently evaluate EYRA scientific claims and source support | Pending | Frozen, human-reviewed task set scored with denominators, citations, disagreements, uncertainty, and failure cases. |
| 5 | Refresh repository inventory and audit register | In progress | Inventory matches a named current commit; P0/P1 items have evidence-based disposition and acceptance criteria. |

The 2026-11-28 readiness review supports internal development only. Do not infer approval for external users or production actions from passing CI or a successful preview.

## 2026-12-01 execution checkpoint

- PR #707 is now on main at the baseline SHA. Its workflow-only change broadens the EYRA schema preflight to all integration SQL tests; the merge triggered the configured Vercel production and GitHub Pages deploy paths. Vercel reported READY on the merge SHA. No deployment command or production mutation was performed in this review.
- PR #705 extends the private-workspace RLS smoke test to detect any non-owner rows, not only rows for a second named account. All three GitHub workflows passed on its exact head; hosted two-account isolation is still not established.
- PR #711's consent-RPC/grant fix and PR #712's owner-scoped file-metadata graph changes passed their recorded exact-head CI/local checks. #711/#712 remain stacked on the team-read and consent-memory branches. #712 excludes private file descriptions from the Knowledge Graph query and does not index document content.
- PR #716's OpenAlex filtering now labels work types and includes newer scholarly categories; local `npm run check` passed on its implementation head. Build and EYLO Quality Gate passed; Product Quality/browser verification was still running when this checkpoint was written.
- The Free Supabase project limit, disabled leaked-password protection requiring a paid-plan owner action, and lack of accepted isolated staging continue to block hosted security acceptance. Do not upgrade or change Auth settings without separate approval.

See [the current technical audit](./TECHNICAL_AUDIT.md) for SHAs, workflow links, verification scope, deployment triggers, and limitations.

## Phase checklist

| Phase | Scope | Status | Next concrete outcome |
| --- | --- | --- | --- |
| 1 | Technical audit and baseline | In progress | Complete source-level review from a checkout; refresh stale inventory; reproduce validation; close or disposition findings with evidence. |
| 2 | Premium UI/UX and design system | In progress | Review every route at mobile and desktop sizes, light/dark themes, keyboard navigation, focus, and reduced motion; implement only evidence-backed issues. |
| 3 | EYRA research intelligence | In progress | Verify live persistence/stream completion, project context boundaries, user-controlled memory, citation identity and claim support, uncertainty labels, and approval behavior. |
| 4 | Scholarly discovery | In progress | Refresh multi-provider latency/partial-failure and deduplication results; run the human-judged retrieval set and report precision@k/nDCG by intent/domain. |
| 5 | Research workspace | In progress | Verify private project, evidence, notes, documents, tasks and exports through create, reload, update, deletion, and ownership checks. |
| 6 | Knowledge graph | In progress | Verify source-backed edges and provenance; label inferred/user-created relationships and validate filtering/expansion behavior. |
| 7 | Research Data Lab | In progress | Verify supported CSV/TSV/JSON/XLSX paths, local-data privacy, descriptive results, assumptions, and reproducible exports. |
| 8 | Funding and collaboration | In progress | Confirm official-source links, dates, eligibility provenance, filters, and saved-item persistence; identify coverage limits explicitly. |
| 9 | Security and privacy | In progress | Resolve migration-history review; verify API authorization and RLS with two synthetic accounts; review upload, rate, secret, deletion, and retention controls. |
| 10 | Performance and scale | Pending | Capture repeatable route/API/bundle measurements and provider resilience before optimization; compare after each change. |
| 11 | Business model and Stripe | In progress | Keep billing unavailable until test-mode lifecycle, webhook verification, server entitlements, and failure/cancellation paths are accepted. Do not activate live billing or decide pricing here. |
| 12 | Testing and QA | In progress | Reproduce the prescribed validation commands and expand regression coverage for verified defects and critical user journeys. |
| 13 | Production infrastructure | In progress | Verify environment separation, deployment identity, migration safeguards, monitoring, backup/restore, and rollback evidence. |
| 14 | Product strategy and positioning | Pending | Review current product claims and competitors against current primary evidence; avoid unmeasured performance or scientific superiority claims. |
| 15 | Release gates | Blocked | Remain no-go until P1 issues are resolved or accepted with evidence and the owner reviews a named release candidate. |

## Work rules

- Keep changes scoped to the next verified issue and preserve existing behavior.
- Use a dedicated branch and draft pull request for each coherent implementation batch.
- Treat external scientific records as source-backed metadata, not verified scientific conclusions.
- Label model inference, hypotheses, uncertainty, and missing evidence.
- Keep data private by default; never use production user data in acceptance tests without explicit consent.
- Do not run destructive migrations, change production data, enable live billing, merge, or deploy without the required owner approval.
- Record the tested commit, environment, workflow run or evidence path, and known limitations.
- Do not call a plan implemented or verified without reviewable artifacts.

## Required cycle report

After each implementation phase, record:

1. Inspected areas and evidence.
2. Verified findings and priority.
3. Implemented changes and changed files.
4. Database changes (or none).
5. Tests actually executed and outcomes.
6. Remaining risks and blockers.
7. Required configuration.
8. Recommended next action.
9. Branch and pull request references.
10. Release decision for the tested commit and environment.

# EYLO Master Execution Plan

## Scope and operating rules

Improve the existing research workspace in dependency order. Keep the claims in product copy aligned with tested behavior. Use evidence and human review for scientific evaluation; retain explicit unknowns. Never perform production promotions, live billing actions, destructive migrations, or credential disclosure as part of this plan.

## Work register

| ID | Priority | Dependencies | Scope | Acceptance criteria | Status | Verification / risks |
|---|---|---|---|---|---|---|
| EYLO-001 | P0 | None | Repository baseline and execution state | Record inspected sources, available evidence, and blockers in the persistent docs | Implemented | GitHub metadata, README, package scripts, discovery proxy, rate-limit, provider coordination, CORS, response-size, and Supabase config were inspected through GitHub. Full checkout unavailable; broad baseline remains incomplete. |
| EYLO-002 | P0 | EYLO-001 | Security and authorization review | Review server routes, RLS, migrations, auth boundaries, secret handling, billing, and data isolation; resolve verified critical findings | In progress | Current read-only route/RLS/security work and existing PRs #691/#705/#711/#712 are being reviewed. CI evidence is branch-scoped; complete route inventory, hosted two-account isolation, storage, billing, and migration-history gates remain open. No clean security bill is claimed. |
| EYLO-003 | P1 | EYLO-002 | Core workflow and scientific trust verification | Validate discovery, source traceability, project context, EYRA evidence/inference labeling, and failure states | Pending | Requires local environment and relevant credentials or fixtures. |
| EYLO-004 | P1 | EYLO-003 | Automated and browser validation | Run documented import, type, lint, unit, build, and applicable browser checks; record exact outputs | Implemented | Local check and exact code-SHA GitHub Build, Product Quality, EYLO Quality Gate, and disposable PostgreSQL workflows passed; hosted acceptance remains blocked. |
| EYLO-005 | P2 | EYLO-004 | Performance, accessibility, and operational readiness | Record measured baselines, fix verified issues, document rollback and recovery | Pending | Metrics and mobile/browser environment not available. |
| EYLO-006 | P2 | EYLO-005 | Independent review and release assessment | Re-review changes and report evidence, residual risk, and blockers | Pending | Must not be marked complete before evidence exists. |

| EYLO-007 | P1 | EYLO-001 | Read-only CI credential minimization | Read-only workflows do not persist checkout credentials and regression tests enforce this | Verified | Two preflight jobs and one public smoke checkout hardened; focused test 2/2 and full local check passed. |

## Next action

Continue EYLO-002 using the prior full-site, security, and commercial-readiness audits. Reconcile date-scoped evidence against current code, then complete a route/RLS/billing authorization matrix. PR #691's head is already an ancestor of main and the credential guard is present; its open, non-mergeable PR appears redundant rather than an unimplemented finding. #705's third-owner read probe is covered by green CI but is not hosted isolation acceptance. Hosted staging identity, two-account isolation, migration/recovery evidence, owner-controlled Auth password protection, and independent scientific review remain open.



### Follow-up delta

- Webhook entitlement owner/session validation is implemented on draft PR #722 (head `8a54a96634e9b2d004ffd0efe25da33403176714`), with eight focused tests and a passing full local check of 1,461 tests. CI remains the next acceptance gate.
- PR #716's exact-head Product Quality failure traced to the partial-retrieval synthetic OpenAlex fixture omitting `type`; that fixture is corrected in commit `9590398d806921cf4b120859bf4532c894fa77f4`. Exact-head CI is pending.
- Next source audit: finish API route authentication and RLS coverage matrix, then prioritize any independently reproducible finding. Do not claim hosted isolation, live billing, or scientific answer quality without the corresponding environment and reviewed data.


### Security follow-up

- Draft PR #723 closes a verified invitation acceptance race through a token-bound compare-and-set transition; full local check passed on its current head. Hosted database concurrency is still an evidence gap.
- Continue EYLO-002 with route-by-route auth and owner/RLS review. Treat CI, synthetic race tests, and preview deployment as separate from live identity isolation.


### Main-base stack review

- Root #701 has been refreshed against current main and its combined source passed the full local checks; exact-head GitHub CI is still completing.
- The #711 memory/Knowledge Graph/multilingual sequence descends from #692, which is 71 commits behind main. Do not equate parent-branch merges or PR-level mergeability with main readiness. Reconcile the complete chain in order and rerun exact-head validation before any main-bound landing decision.


### Root branch checkpoint

- PR #692 root now includes current main and passes full local checks (1,462 tests). Its children in the EYRA memory/research stack do not yet include that merge and remain blocked until the root refresh is propagated in order.


## Current execution checkpoint (2026-12-01)

- #707 is already merged to current main; its workflow changes can trigger configured deployment integrations on matching main changes. No deployment command was run in this cycle.
- #692 and separate #701 roots are refreshed to current main. Root #692's immediate open child #693 has now received the current root through a non-force merge and passed the full local check (1,466 tests); exact-head Product Quality is still running.
- #711 passed a fresh local full check on its exact remote head, with Product Quality and disposable PostgreSQL preflight green. It is not current-main ready: refreshing the base stack surfaces eight source/test/manifest conflicts. Resolve them on a reviewable branch before updating dependent PR heads.
- Keep PR #716's scholarly type filter and labels as the primary current discovery improvement; exact-head Build, Product Quality and Quality Gate are green. Continue with provider-backed relevance evaluation only when reproducible, human-judged data is available.
- Continue EYLO-002 with route-by-route authenticated ownership and RLS verification. Keep #722 and #723 as existing security fixes; do not duplicate their implementation.
- Do not merge, deploy, execute hosted migrations, change production Auth/billing, or spend funds without separate authorization.

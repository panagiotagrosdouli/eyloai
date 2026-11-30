# EYLO Master Execution Plan

## Scope and operating rules

Improve the existing research workspace in dependency order. Keep the claims in product copy aligned with tested behavior. Use evidence and human review for scientific evaluation; retain explicit unknowns. Never perform production promotions, live billing actions, destructive migrations, or credential disclosure as part of this plan.

## Work register

| ID | Priority | Dependencies | Scope | Acceptance criteria | Status | Verification / risks |
|---|---|---|---|---|---|---|
| EYLO-001 | P0 | None | Repository baseline and execution state | Record inspected sources, available evidence, and blockers in the persistent docs | Implemented | GitHub metadata, README, package scripts, discovery proxy, rate-limit, provider coordination, CORS, response-size, and Supabase config were inspected through GitHub. Full checkout unavailable; broad baseline remains incomplete. |
| EYLO-002 | P0 | EYLO-001 | Security and authorization review | Review server routes, RLS, migrations, auth boundaries, secret handling, billing, and data isolation; resolve verified critical findings | Pending | Route and migration inventory still needed. No vulnerability conclusion from partial source review. |
| EYLO-003 | P1 | EYLO-002 | Core workflow and scientific trust verification | Validate discovery, source traceability, project context, EYRA evidence/inference labeling, and failure states | Pending | Requires local environment and relevant credentials or fixtures. |
| EYLO-004 | P1 | EYLO-003 | Automated and browser validation | Run documented import, type, lint, unit, build, and applicable browser checks; record exact outputs | Pending | Checks were not run in this baseline session because a checkout/runtime was not available. |
| EYLO-005 | P2 | EYLO-004 | Performance, accessibility, and operational readiness | Record measured baselines, fix verified issues, document rollback and recovery | Pending | Metrics and mobile/browser environment not available. |
| EYLO-006 | P2 | EYLO-005 | Independent review and release assessment | Re-review changes and report evidence, residual risk, and blockers | Pending | Must not be marked complete before evidence exists. |

## Next action

Obtain a local checkout of the new working branch in an authorized workspace, read this state, then continue EYLO-002 with repository-wide route, migration, RLS, and dependency inspection. Do not repeat the baseline work already recorded here.

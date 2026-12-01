# Production Readiness

## Current verdict

**Not assessed / not ready to declare.** This session did not run a production build, automated suite, live release probe, deployment inspection, mobile check, accessibility assessment, recovery drill, or credential-dependent integration check.

## Gate evidence

| Gate | Evidence required | Status |
|---|---|---|
| Critical vulnerabilities resolved | Complete route/RLS/dependency review and finding closure | Incomplete |
| Core research workflows function | Auth, discovery, save, project, EYRA and funding workflow checks | Incomplete |
| Scientific citations traceable | Source-link and claim-support audit | Incomplete |
| Authentication and authorization | Route matrix plus cross-user isolation tests | Incomplete |
| Database changes safe | Migration review and staged execution evidence | Incomplete |
| Production build and tests pass | Exact CI-equivalent outputs on branch | Not run |
| Mobile and accessibility assessed | Device/browser matrix and accessibility evidence | Not run |
| Performance measured | Reproducible baseline and budgets | Not run |
| Billing secure | Checkout, webhook, replay, entitlement tests | Incomplete |
| Recovery documented and practiced | Backup/restore and rollback evidence | Incomplete |
| Operational blockers disclosed | Configuration and infrastructure review | Incomplete |

Production promotion remains out of scope until the required gates are evidenced.


## Current branch checks (2026-11-30)

Local `npm run check` and GitHub Actions Build, Product Quality, EYLO Quality Gate, and disposable PostgreSQL preflight passed on code SHA `99b2611`; the deterministic discovery benchmark passes 5/5 synthetic cases. Vercel Preview did not build because the project reported its build-rate limit. `npm run release:readiness` returns **NO-GO**: an owner-confirmed isolated staging database and identities, hosted Auth and two-user isolation checks, file/product acceptance, operations/recovery evidence, and human review remain missing. CI fixtures do not clear hosted gates.

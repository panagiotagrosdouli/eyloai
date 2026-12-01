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

## Current evidence checkpoint (2026-12-01)

The current main baseline is `5bab7685b319b1eb6a1019ddf81d0e7c7be6b976`. PR #707's merge initiated the normal main-branch Vercel production and GitHub Pages deployment paths; the Vercel production deployment reported READY for that exact SHA. This establishes deployment identity/status, not application acceptance or authorization to deploy future changes.

Open development evidence includes: PR #705 exact-head Build/Product Quality/EYLO Quality Gate passing; PR #711 exact-head Product Quality and disposable PostgreSQL preflight passing; PR #712 exact-head Product Quality passing; and PR #716 exact-head Build and EYLO Quality Gate passing while Product Quality/browser checks were still in progress at the time of this record. Local `npm run check` passed on #716 source changes (1,452 tests plus imports, typecheck, lint, build and bundle ceiling). These checks do not substitute for hosted account isolation, authenticated persistence, production schema validation, or human scientific review.

**Verdict remains NO-GO for external pilot, public beta, or paid launch.** The connected Supabase organization remains on Free and has no capacity for a separate staging project. Leaked-password protection requires an owner-managed plan/settings action. No paid resource, production deployment command, database migration, production Auth setting, billing action, or user-data mutation was performed in this review.


## Evidence update (2026-12-01)

- PR #707 is merged into main at `5bab7685b319b1eb6a1019ddf81d0e7c7be6b976`. Its GitHub Pages and configured Vercel integration may deploy automatically on matching main changes; review of this cycle did not invoke deployment. A successful Vercel commit status is deployment identity/status only, not functional acceptance.
- Exact-head Build, Product Quality and EYLO Quality Gate pass on #716 head `9590398d806921cf4b120859bf4532c894fa77f4` and #692 head `18f68ee5975bd59c3b11cf027cd2bfc29df64a18`.
- #711 exact head has passing local full check, Product Quality and disposable PostgreSQL preflight, but its stack base conflicts with current main. This is not a main-ready merge.
- No hosted staging isolation, hosted migration rehearsal, disaster-recovery evidence, user-reviewed scientific quality benchmark, or launch approval was established by these checks. Readiness remains NO-GO.

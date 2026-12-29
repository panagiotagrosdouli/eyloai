# Release readiness report, 29 December 2026

## Decision: NO-GO for production

The defects found in this pass are fixed and repository checks pass. No product has hosted acceptance, the new
migration has not been applied to any hosted project, and real Auth, Storage, AI, scholarly-provider and Stripe
behaviour are unverified.

## Fixed in this pass

| Severity | Finding | Fix |
|---|---|---|
| High | `/api/research/discover` let any signed-in account trigger unlimited metered AI calls | Reserves one EYRA action under the plan limit; fails closed |
| Medium-high | A removed team member could rejoin with an older pending invite | Removal cancels outstanding invites |
| Medium | Team admins could demote and remove other admins and members | Owner-only, as the UI and original policy intended |
| Medium | Banned or deletion-pending accounts could write through `SECURITY DEFINER` functions | Account trigger on affected tables; lock policy on five newer tables |
| Medium (depends on hosted grants) | `anon`/`authenticated` could hold `TRUNCATE`, which RLS does not restrict | Revoked, including default privileges |
| Low | A file version row could name another user's storage folder | Check constraint (`NOT VALID`) |
| Medium | Plan changes in the Stripe portal did not change the entitlement | Plan derived from the billed price |
| Medium | Renewal date empty on current Stripe API versions | Read from subscription items |
| Medium | Research pathway dropped all non-Latin titles and merged different DOIs | DOI- and Unicode-title-aware merge that keeps provider list |
| Low | Research retrieval retried non-retriable 4xx | Stops after one attempt |
| Low (privacy) | Fonts loaded from Google on every visit | Self-hosted |
| Low (accessibility) | Unlabelled selects on Watchlists and Team planner | Labelled; product sweep now checks names |
| Low | New research records defaulted to the UTC date | Local date |

## Behaviour changes to approve

- An uncached research pathway now counts as one monthly EYRA action when a metered AI provider is configured.
- Team admins can no longer change roles or remove other members.
- A subscription whose price is neither `STRIPE_PRO_PRICE_ID` nor `STRIPE_FOUNDER_PRICE_ID` grants no paid plan. Keep
  retired price IDs in mind before rotating prices: subscribers on an old price would drop to free on their next update.

## Validation

| Check | Result |
|---|---|
| `npm ci` (Node 24.24.0) | pass |
| `npm run check` (imports, typecheck, lint, tests, build) | pass; 3443 tests, 0 failed, 0 skipped (baseline 3433) |
| `npm audit` | 0 vulnerabilities |
| PGlite SQL suites (`scripts/integration/check-local-pglite.mjs`) | 25 PASS lines, exit 0 |
| Browser suites, local Chrome with synthetic fixtures | 11 passed; 5 not runnable without staging (below) |
| Product sweep | 82 routes and 11 project destinations; covers all 77 product routes |
| CI: build, imports, verify, build-and-benchmark, disposable PostgreSQL, full local Supabase | pass |
| CI: merge-eligibility | fails only with `draft_pull_request` |
| `release:readiness`, `release:full-platform` | NO-GO (expected: hosted evidence missing) |
| `config:check`, `db:verify-staging-schema`, `test:staging:storage`, `db:backend-contract` | blocked: variables or staging report missing |
| `benchmark:human` | not run: needs a retrieval file and human labels |

## Database

The new migration `20261229090000_authorization_hardening.sql` was replayed only on disposable databases. A two-account
probe (PostgreSQL 16, before the fix) covered 57 public tables with RLS, 136 policies and 36 `SECURITY DEFINER`
functions; it found no cross-account read, change or delete of private rows through ordinary table access. The six
excluded migrations were not tested. Before hosted rollout: reconcile history, back up, apply to staging, then inspect
existing `eylo_file_versions.storage_path` values before `validate constraint eylo_file_versions_path_owner`.

## Scope limits of the review

The database received a dedicated two-account review. Server code review targeted billing, webhook, research pipeline,
cron, meetings, contact and account deletion; `api/eyra*.js` and `api/discovery.js` were not re-audited line by line and
rely on their existing tests. Frontend review was targeted (URLs, CSV export, dates) plus the browser sweep, not a full
read of `src/`. No manual screen reader or physical device testing. Two planned independent reviews stopped on a usage
limit, and the final diff had no independent review.

## External blockers and next action

| Blocker | Needed | Command |
|---|---|---|
| Hosted schema | Separate staging project, `EYLO_STAGING_SUPABASE_REF`, `EYLO_STAGING_CONFIRMED_REF`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SECRET_KEY` | `npm run db:verify-staging-schema` |
| Storage | Same, plus disposable accounts | `npm run test:staging:storage` |
| Two-account browser acceptance | `EYLO_E2E_BASE_URL`, `EYLO_E2E_ALLOWED_HOST`, host and guest email/password | `node tests/e2e-{eylo-2030,learn,native-meetings,quiz-generator,time-tracker}.mjs` |
| Project concurrency | Isolated staging, two accounts, explicit write permission | `npm run test:e2e:project-concurrency` |
| Stripe lifecycle | Test-mode `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, both price IDs, `EYLO_BILLING_TEST_ENABLED=1` on staging | signed test checkout, renewal, plan switch, cancel |
| AI and scholarly providers | `OPENAI_API_KEY` or gateway credentials, `OPENALEX_API_KEY`, network access | `npm run benchmark:relevance:live` |
| Contact mail | `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `RESEND_FROM_EMAIL` | `npm run config:check` |
| Scientific quality | Human raters | `docs/EYRA_HUMAN_EVALUATION_PROTOCOL.md` |
| Deployment | Owner authorization | none taken |

**Next action:** provision a separate Supabase staging project with two disposable accounts, apply the migrations
there, and run the commands above in order.

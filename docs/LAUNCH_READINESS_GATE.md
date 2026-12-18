# EYLO — Launch readiness gate

This is a release **gate**, not a claim that EYLO is already production-ready. Keep all items unchecked until a reviewer has recorded successful, source-matched acceptance in a separate authorized staging environment. Production promotion and live payments require separate explicit owner authorization.

## Gate A — Quality and deployment

- [ ] Latest main-branch GitHub **Build** and **Product quality** runs pass.
- [ ] Production deployment serves the same reviewed commit and the home/search/library/project routes load on desktop and mobile.
- [ ] No production secret or Supabase service-role credential is bundled into the browser.

## Gate B — Live research (with real network responses)

- [ ] Test research queries in biomedical, computer-science, climate and social-science domains; inspect top-10 results against the linked primary source.
- [ ] Verify de-duplication by DOI and absence of metadata-only pseudo-papers.
- [ ] Simulate upstream timeout and HTTP 429; the UI reports partial retrieval and does not present an outage as “nothing exists”.
- [ ] Verify an EYRA claim links to a real retrieved source and clearly labels model inference.
- [ ] Verify funding results from official notices; deadlines, location and eligibility are not invented.

## Gate C — Two-user Supabase acceptance test

Before hosted acceptance, run `scripts/backend-contract-readiness.sql` on the owner-confirmed target using a trusted database operator and export only its JSON metadata result. Run `npm run db:backend-contract -- <report.json>` against that result. Missing RPC signatures, unsafe anonymous execution, missing memory tables/RLS or supervision columns block this preflight. The disposable PostgreSQL CI exercises positive and negative controls; it cannot substitute for hosted two-account acceptance. A metadata pass never authorizes production changes.


**Use a separate, owner-confirmed staging Supabase project and two disposable accounts.** Independently verify its identity and the matching Preview deployment. Never run acceptance writes against live EYLO (`kbzjngpzxpniaumlupaa`) or the unrelated connected project (`umzrggayitzfgrrofjnw`).

1. Register test account A and test account B; verify login, logout, password reset and session expiration.
2. Under A, create a project and save one paper. Link that paper to the project.
3. Refresh, sign out and sign in again as A. Verify both records and link persist.
4. Under B, check that A's paper/project do not appear.
5. Attempt to read, update and delete A's exact known record IDs while authenticated as B through the browser Data API. All attempts must be denied or return no row; A's records must remain unchanged.
6. Under A, unlink and delete the saved paper. Confirm project-link state and UI reflect the database result.
7. Repeat with saved researcher and funding opportunity, including an older linked record outside the first 100 global Library records.
8. Run Supabase database security advisors and inspect every exposed table's RLS policies.

- [ ] All steps completed and results captured, with no sensitive customer data in screenshots or logs.

## Gate D — Billing and entitlements

- [ ] Verify Stripe test-mode credentials, signed webhook handling and customer mapping in staging. No live charges or paid-plan activation without separate owner authorization.
- [ ] Test checkout, successful renewal, cancellation, failed payment, billing portal and duplicate-checkout prevention.
- [ ] Verify backend limits for free, paid, revoked and expired entitlements.
- [ ] Ensure any incomplete payment integration is explicitly unavailable, not advertised as functional.

## Gate E — Legal, privacy and operations

- [ ] Publish jurisdiction-appropriate Terms, Privacy Notice, contact and deletion/retention policies after legal review.
- [ ] Verify privacy controls, backup and recovery procedure, monitoring, incident response, rate limits and owner contact.
- [ ] Obtain usability feedback from real external testers and act on critical blockers.

## Release decision

**NO-GO until A–E pass and the owners record evidence and sign-off.** CI green is necessary but cannot substitute for live cross-account RLS, research quality, payment and recovery verification.

The GitHub repository's Supabase URL, deployed environment variables and any connected Supabase workspace must be confirmed to refer to the same intended system before database testing or migrations.

## Latest evidence snapshot — 2026-10-31

- Production URL: [https://eyloai.vercel.app](https://eyloai.vercel.app)
- Reviewed production commit: `f6693282cef388c30d8ec72e21dc590ecc67b2c9` (PR #192); Vercel deployment `dpl_ByyjuQbj1FQX9jXbDxHJnzeetKR2` is `READY` and aliased to the production domain.
- PRs #191 and #192 passed Vercel status checks. Local `npm run check` passed with 115 tests, typecheck, lint, and production build.
- Production public smoke checks passed 8/8: landing HTML, release manifest, robots policy, discovery route, login route, registration route, password-recovery route, and server capability endpoint.
- Production capabilities: AI available, billing disabled, scheduled monitoring unavailable, institution analytics available. No live charges were enabled.
- The corrected live proxy benchmark received arXiv results; the previous Node benchmark had falsely marked arXiv unavailable because it depended on the browser-only `DOMParser`. Across 5 queries, 3–4 of 5 indexes responded. Europe PMC returned HTTP 503; Semantic Scholar returned HTTP 429 in 4/5 queries.
- Only 2/5 queries met the minimum source-coverage criteria. Their average heuristic anchor coverage was 0.65; one passed and one failed the heuristic gate. The remaining three queries had fewer than five results or insufficient source diversity. This benchmark is not a human-judged relevance study; keep the release decision NO-GO.

These checks do not prove cross-user Supabase RLS, authenticated persistence/deletion, EYRA scientific accuracy, complete DOI metadata fidelity, mobile coverage, or payment flows. Keep all launch-gate boxes unchecked until their own evidence is recorded.

## Discovery proxy response safety — draft change (2026-11-06)

The public `/api/discovery` handler currently fetches from an allowlist of scholarly providers. The proposed change caps provider response bodies at 4 MiB in the server-side stream reader, independent of whether the provider provides an honest `Content-Length`. Oversized results fail with an uncached HTTP 502 and code `SOURCE_RESPONSE_TOO_LARGE`; they must not be confused with an empty scientific search result. A header-only length check is insufficient, so the reader also counts received bytes.

The proxy also forces a safe response media type (JSON for metadata providers, Atom XML for arXiv) and `X-Content-Type-Options: nosniff`, avoiding direct reflection of an upstream `text/html` response under EYLO's origin.

**Limits:** This does not implement per-IP rate limiting, authenticated quotas for public discovery, or full provider content validation. Review provider-specific payload sizes and false positives with a real network benchmark before deploying. Verify that a provider error and an oversized response are communicated as source failures, never zero evidence.

## Current verification snapshot — 2026-11-07

### Confirmed fixes on main

- PR #206: Institution Analytics defaults to disabled; the endpoint returns an uncached 503 and does not call Supabase until explicitly enabled. CI passed. No live database verification was done.
- PR #219: Removed browser-side hard-coded Supabase fallback values. CI passed.
- PR #220: Removed server-side Analytics Supabase fallbacks; explicitly missing or invalid configuration fails closed. CI passed.

### Production blocker

The GitHub public smoke workflow tested `https://eyloai.vercel.app` against main commit `affcd76e50d750c33667623e1a540a6f9ca16a88` and received HTTP 404 for all 8 checks (landing, manifest, robots, discovery, login, registration, recovery and capabilities). A GitHub Pages deployment succeeded for the same commit, but it is not the Vercel project and does not host the Vercel serverless API. The available Vercel connection did not return an `eyloai` project or deployment. The cause and correct project/domain mapping have not been verified.

### Gates still BLOCKED / NOT RUN

- Actual deployed Supabase project ID and environment values: **BLOCKED** (correct Vercel/Supabase project access not available).
- Live RLS policy review and two-account read/write/delete isolation: **NOT RUN**.
- Production OAuth/password recovery and authenticated persistence/deletion: **NOT RUN**.
- Human-judged scholarly retrieval evaluation: **NOT RUN**. Existing benchmark setup does not substitute for human relevance judgments.
- EYRA claim/citation audit, billing lifecycle, recovery and mobile/accessibility acceptance: **NOT RUN**.
- Vercel production deployment for the reviewed main commit: **NOT VERIFIED**.

**Release decision: NO-GO** for public production and closed researcher pilot until the 404 is resolved and the relevant live data-security and research-quality gates pass. GitHub Pages success and CI success do not establish Vercel production readiness.

## Current market candidate — 2026-11-13

Primary target: a verified Vercel Preview linked to a separate authorized Supabase staging project, not a static Pages deployment and not the live database. The first market scope is `research-workspace-v1`: account access/recovery, sourced discovery, canonical Library, Projects/workplans/review protocols, Notes/Files, authenticated EYRA, privacy/export/deletion, and the promised provider integrations. This scope does not claim all 77 products complete.

Run `npm run release:readiness` from the reviewed candidate checkout. The default ledger is `docs/release/market-readiness-evidence.json`; it deliberately records unexecuted hosted gates as NOT_RUN and exits1 / NO-GO. A green local fixture or CI suite cannot satisfy a hosted/human gate. Reports must match the candidate SHA and confirmed infrastructure, be recent, contain an accountable reviewer and sanitized artifact reference, and cover each required assertion. A fully compatible evidence set yields only READY_FOR_OWNER_REVIEW, never production authorization. This checks report compatibility, not the honesty of reports or independent execution; reviewers must inspect artifacts.

The current live scholarly diagnostic remains failed at strict 3/5 source coverage. Hosted Auth, isolation, Storage byte access, live OpenAI, Stripe test lifecycle, LiveKit media, account deletion, operational recovery, legal review and external pilot feedback remain unverified. The per-product matrix is not replaced by this release gate. Old production observations below/above are historical and do not establish the current deployment's identity or readiness.

Same-route account-switch browser regression reproduced stale private page state before the identity-keyed private route fix. Workspace export v2 now includes the canonical research/productivity/learning/file-metadata/EYRA collections, with ownership revalidation and original size/row limits. Uploaded bytes, provider/billing records and backups remain excluded; this is not a full DSAR or verified account-deletion workflow.

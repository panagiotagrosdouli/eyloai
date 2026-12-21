# Hosted acceptance review, 21 December 2026

**NO-GO.** Base [PR #1441](https://github.com/panagiotagrosdouli/eyloai/pull/1441) at 97808b07c333655c9b417ba7a6d50131c20d84cc was already merged when this review began. Main 5380f6aa had the same tree. The new PR description records the exact candidate SHA, timestamps and CI links after publication. This file cannot attest to its own commit.

## Verified through read-only metadata

Vercel reported **CANCELED** for #1441 deployment dpl_Avf5LSVqb7bFKjAxmptbreW5Ufm8 despite GitHub's successful Vercel status. Eleven project variables targeted production, zero targeted Preview. Supabase inventory showed the EYLO default branch with MIGRATIONS_FAILED and an unrelated inactive project. That label does not diagnose the deployed schema. No separate authorized database, credentials or write approval exist for this run.

The ignored-build script deliberately exits zero on an unsafe Preview. A nonzero exit permits the build to continue and the build itself rechecks identity. Do not remove the guard, copy production variables or override the ignore command. No alternative production target is allowed.

## Staging setup and rollback

1. An owner must supply a separate disposable project and independently confirm its reference and isolation. Use two disposable accounts, captured test mail only, isolated buckets, disabled external jobs and no production or paid integrations. Keep credentials and browser state out of the repository. Never send actual messages.
2. In Vercel select only Preview and the candidate branch. Set EYLO_ENVIRONMENT to staging. Set EYLO_STAGING_SUPABASE_REF and EYLO_STAGING_CONFIRMED_REF to the independently verified reference. Set VITE_SUPABASE_URL and SUPABASE_URL to that project's exact HTTPS origin. Set VITE_SUPABASE_ANON_KEY to its public key and SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY to the corresponding private server credential. Disable the legacy proxy. An opaque key's ownership must be checked independently.
3. Review the migration plan, grants, ownership, storage, scheduled triggers and six excluded migrations. Reconcile history and known divergence before separately authorized writes. Back up the disposable target, rehearse restore into another disposable instance and compare history, policies and synthetic fixtures. On mismatch stop, isolate the failed target, restore the verified snapshot and repeat checks. Do not rewrite history or replay cron, monitoring or notification effects.
4. Trigger a normal Preview build for the exact reviewed SHA. Verify project, team, immutable URL, deployment ID, READY state and commit directly in Vercel. Set EYLO_E2E_ALLOWED_HOST, EYLO_E2E_BASE_URL and EYLO_EXPECTED_SHA for the isolated runner. Run `node scripts/preview-preflight.mjs`. Inspect effective headers, CSP, cookies, CORS, missing routes, direct SPA loads, source maps, anonymous denials and function responses. Roll back by stopping the candidate and returning to the last verified isolated Preview. Never promote a test deployment.
5. Authenticated checks require separate authorization. Exercise registration, login, refresh, expiry, logout, recovery with captured links, wrong/expired identity, two simultaneous accounts, foreign reads and writes, deletion and rejection of subsequent login. Confirm cleanup. Never use a real inbox. Retain sanitized results only.

## Blocked suites

No authenticated suite ran against a hosted target. Learn, quiz generator, time tracker and native meetings require test-only accounts and explicit mutation consent. EYLO 2030 requires authorized storage state. Project concurrency requires a confirmed staging URL, matching public key, two isolated identities and ephemeral-write approval. Use the [manifest](../../config/environment-manifest.json) and each script's preconditions. For each flow verify keyboard and mobile behavior, loading, empty and failure states, cancellation, retry, navigation and refresh. Check long sessions for retained listeners and memory growth. Capture no personal data.

## Stripe test plan, blocked

- Verify an isolated test account, test-only prices and webhook endpoint, no production database, customer or credentials. Disable mail, live mode and real payment methods. Do not submit a charge.
- Verify anonymous and wrong-owner checkout denial, server-side price selection and rejection of arbitrary redirects. Use isolated synthetic payment events only with explicit approval.
- Verify invalid signatures, stale timestamps, modified bodies, wrong environment and unknown customers cause no writes. Deliver a valid test event twice and concurrently. Require one durable transition and idempotent acknowledgement.
- Replay payment failure, recovery, upgrade, downgrade, cancellation at term, immediate revocation, expired subscription and out-of-order events. Check entitlement and usage limits in two isolated sessions. A late event must not restore revoked access.
- Compare before/after test records, remove fixtures, revoke test sessions and retain sanitized event counts. Never replay test traffic to a production webhook. No owner waiver recorded.

## Provider and human review, blocked

Use a nonproduction provider with an approved budget and reviewed synthetic prompts. Check prompt and token limits, malformed streams, cancellation, timeouts, duplicate submission, bounded retries, rate limits, quota exhaustion and redacted logs. Verify actual usage against the reservation ledger. Record upstream discovery outages independently. Require independent reviewers to judge a frozen corpus and citations against source passages, record disagreement and adjudicate it. Keep quoted evidence, inference and unsupported or uncertain claims separate. No human judgments, live responses or spend are inferred from fixtures.

## Commands and limitations

Local checks use Node 24.24.0, npm ci, npm ls --all, npm outdated, npm audit, npm run check, npm run db:review-plan, npm run db:reconcile-manifest, npm run config:manifest, node scripts/integration/check-local-pglite.mjs, node scripts/audit-product-inventory.mjs and actionlint. Run local browser scripts with the installed Chromium and EYLO_DIRECTORY_ROUTES=1. The workspace and full-platform gates are `npm run release:readiness` and `npm run release:full-platform`. Also run `npm run config:check` and `npm run db:backend-contract`. No local result substitutes for external evidence.

ESLint 10 remains outside eslint-plugin-react's supported range. Keep matching ESLint configuration and Node 24 types. Tailwind 4 requires a separate CSS pipeline migration and layout validation. The release report links all five PR workflows. Manual operational workflows and protected deployment actions are unverified unless independently executed.

## Hosted acceptance matrix

Each path is relative to an approved immutable Preview. No usable origin was available. For every row, opening the route, rendering its shell, testing the primary interaction and API, verifying identity isolation, and checking provider behavior remain **blocked**. No hosted URL, action result or screenshot exists. The [source inventory](../integration/product-matrix.json) records implementation references. Shared hosts do not establish embedded feature acceptance.

ID | Product | Planned host | Route | Shell | Functional | Auth | Provider
---:|---|---|---|---|---|---|---
1 | EYLO Life | `/life` | blocked | blocked | blocked | blocked | blocked
2 | EYLO Calendar | `/calendar` | blocked | blocked | blocked | blocked | blocked
3 | EYLO Notes | `/notes` | blocked | blocked | blocked | blocked | blocked
4 | EYLO Spaces | `/tools/spaces` | blocked | blocked | blocked | blocked | blocked
5 | EYLO Memory | `/tools/memory` | blocked | blocked | blocked | blocked | blocked
6 | EYLO Notifications | `/notifications` | blocked | blocked | blocked | blocked | blocked
7 | EYLO Personal Dashboard | `/home` | blocked | blocked | blocked | blocked | blocked
8 | EYLO Learn | `/learn` | blocked | blocked | blocked | blocked | blocked
9 | EYLO Study Planner | `/study-planner` | blocked | blocked | blocked | blocked | blocked
10 | EYLO Flashcards | `/flashcards` | blocked | blocked | blocked | blocked | blocked
11 | EYLO Quiz Generator | `/quiz-generator` | blocked | blocked | blocked | blocked | blocked
12 | EYLO Skills | `/tools/skills` | blocked | blocked | blocked | blocked | blocked
13 | EYLO Career | `/workspace/careers` | blocked | blocked | blocked | blocked | blocked
14 | EYLO CV Builder | `/cv-builder` | blocked | blocked | blocked | blocked | blocked
15 | EYLO Interview Simulator | `/tools/interview` | blocked | blocked | blocked | blocked | blocked
16 | EYLO Files | `/files` | blocked | blocked | blocked | blocked | blocked
17 | EYLO Create | `/documents/new` | blocked | blocked | blocked | blocked | blocked
18 | EYLO Document Editor | `/documents/new` | blocked | blocked | blocked | blocked | blocked
19 | EYLO Presentations | `/pitchdeck` | blocked | blocked | blocked | blocked | blocked
20 | EYLO Spreadsheets | `/tools/spreadsheets` | blocked | blocked | blocked | blocked | blocked
21 | EYLO Universal Search | `/workspace/search` | blocked | blocked | blocked | blocked | blocked
22 | EYLO Translate | `/tools/translate` | blocked | blocked | blocked | blocked | blocked
23 | EYLO Knowledge Graph | `/knowledge-graph` | blocked | blocked | blocked | blocked | blocked
24 | EYLO Agent | `/home?eyra=open` | blocked | blocked | blocked | blocked | blocked
25 | EYLO Workflow Builder | `/tools/workflows` | blocked | blocked | blocked | blocked | blocked
26 | EYLO Automations | `/automations` | blocked | blocked | blocked | blocked | blocked
27 | EYLO Research Radar | `/radar` | blocked | blocked | blocked | blocked | blocked
28 | EYLO Voice | `/labs/voice` | blocked | blocked | blocked | blocked | blocked
29 | EYLO Smart Import | `/workspace/careers` | blocked | blocked | blocked | blocked | blocked
30 | EYLO AI Verification | `/tools/evidence-ledger` | blocked | blocked | blocked | blocked | blocked
31 | EYLO Export Center | `/settings` | blocked | blocked | blocked | blocked | blocked
32 | EYLO Teams | `/collaboration/teams` | blocked | blocked | blocked | blocked | blocked
33 | EYLO Meetings AI | `/meetings` | blocked | blocked | blocked | blocked | blocked
34 | EYLO Connect | `/collaboration/connect` | blocked | blocked | blocked | blocked | blocked
35 | EYLO Community | `/collaboration/community` | blocked | blocked | blocked | blocked | blocked
36 | EYLO Discover | `/search` | blocked | blocked | blocked | blocked | blocked
37 | EYLO Studio | `/tools/studio` | blocked | blocked | blocked | blocked | blocked
38 | EYLO Activity History | `/activity` | blocked | blocked | blocked | blocked | blocked
39 | EYLO Admin Operations | `/tools/admin` | blocked | blocked | blocked | blocked | blocked
40 | EYLO Feature Health | `/foryou` | blocked | blocked | blocked | blocked | blocked
41 | EYLO Auto-Save | `/notes` | blocked | blocked | blocked | blocked | blocked
42 | EYLO Self-Healing | `/tools/self-healing` | blocked | blocked | blocked | blocked | blocked
43 | EYLO Offline | `/offline` | blocked | blocked | blocked | blocked | blocked
44 | EYLO Accessibility | `/home` | blocked | blocked | blocked | blocked | blocked
45 | EYLO Onboarding | `/home` | blocked | blocked | blocked | blocked | blocked
46 | EYLO Feedback | `/collaboration/feedback` | blocked | blocked | blocked | blocked | blocked
47 | EYLO AI Workspace Command Center | `/home?eyra=open` | blocked | blocked | blocked | blocked | blocked
48 | Evidence Ledger | `/tools/evidence-ledger` | blocked | blocked | blocked | blocked | blocked
49 | Research Reproducibility Studio | `/tools/reproducibility` | blocked | blocked | blocked | blocked | blocked
50 | Research Collaboration Matcher | `/researchers` | blocked | blocked | blocked | blocked | blocked
51 | Academic Writing Assistant | `/tools/evidence-ledger` | blocked | blocked | blocked | blocked | blocked
52 | Methodology Coach | `/tools/methodology` | blocked | blocked | blocked | blocked | blocked
53 | Peer Review Workspace | `/collaboration/peer-review` | blocked | blocked | blocked | blocked | blocked
54 | Project Intelligence | `/tools/project-intelligence` | blocked | blocked | blocked | blocked | blocked
55 | Knowledge Timeline | `/tools/project-timeline` | blocked | blocked | blocked | blocked | blocked
56 | Decision Workspace | `/tools/decisions` | blocked | blocked | blocked | blocked | blocked
57 | Research-to-Product Studio | `/tools/project-overview` | blocked | blocked | blocked | blocked | blocked
58 | Research Intelligence | `/search` | blocked | blocked | blocked | blocked | blocked
59 | Thesis Studio | `/tools/thesis-studio` | blocked | blocked | blocked | blocked | blocked
60 | Experiment Lab | `/tools/experiments` | blocked | blocked | blocked | blocked | blocked
61 | Business Intelligence | `/tools/business` | blocked | blocked | blocked | blocked | blocked
62 | Literature Review Studio | `/literature-review` | blocked | blocked | blocked | blocked | blocked
63 | Citation Network | `/knowledge-graph` | blocked | blocked | blocked | blocked | blocked
64 | Research Ethics | `/tools/ethics` | blocked | blocked | blocked | blocked | blocked
65 | Scientific Figures | `/labs/data` | blocked | blocked | blocked | blocked | blocked
66 | Research Journal | `/tools/journal` | blocked | blocked | blocked | blocked | blocked
67 | Academic Supervisor | `/researchers` | blocked | blocked | blocked | blocked | blocked
68 | Conference Hub | `/tools/conferences` | blocked | blocked | blocked | blocked | blocked
69 | Publication Tracker | `/tools/publications` | blocked | blocked | blocked | blocked | blocked
70 | Research Budget | `/tools/research-budget` | blocked | blocked | blocked | blocked | blocked
71 | Smart Forms | `/tools/forms` | blocked | blocked | blocked | blocked | blocked
72 | Survey Analytics | `/labs/data` | blocked | blocked | blocked | blocked | blocked
73 | Data Catalog | `/labs/data` | blocked | blocked | blocked | blocked | blocked
74 | Project Templates | `/projects` | blocked | blocked | blocked | blocked | blocked
75 | Time Tracker | `/time-tracker` | blocked | blocked | blocked | blocked | blocked
76 | API & Developer Hub | `/tools/developer` | blocked | blocked | blocked | blocked | blocked
77 | Institutional Portal | `/institution` | blocked | blocked | blocked | blocked | blocked

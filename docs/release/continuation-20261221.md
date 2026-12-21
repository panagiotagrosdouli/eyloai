# EYLO continuation, 21 December 2026

**Blocked | Production NO-GO.** Base [main at 0ab8a4a0](https://github.com/panagiotagrosdouli/eyloai/commit/0ab8a4a0079777de635d93ae762ad83e8b40612e) includes #1442. The PR records the final SHA, exact deployment and post-publication workflow results. No promotion or external test consent is implied.

## Verification levels

- **Verified** means directly inspected repository or control-plane metadata.
- **Locally verified only** covers the named assertion with isolated or synthetic inputs, including disposable CI services.
- **Hosted verified** requires an independently checked target and evidence linked to the requested revision. No product qualifies in this review.
- **Inferred** means a hypothesis requiring further measurement.
- **Blocked** means a prerequisite or independent result is missing.
- **Not applicable** is used for absent project-specific destinations and conditional failure diagnostics.

## Verified | Inventory and changes

The initial scan covered 1,915 tracked files, including 543 under src, 12 under api, 52 under server, 61 under supabase and 630 under tests. The 37 open PR numbers and 18 issue numbers were unchanged from the [prior inventory](full-update-20261221.md). File enumeration, contract tests and targeted source review do not establish exhaustive behavioral coverage.

Updated Supabase JS to 2.121.0 on Node 24.24.0. ESLint 9.39.5 is deprecated, but eslint-plugin-react permits versions only through the 9.x line. Keep @eslint/js aligned, Node types on 24 and Tailwind 3 until a separate v4 CSS migration can be checked. No peer overrides.

The sign-in callback clears URL diagnostics, codes and tokens after session processing and ignores obsolete completions. Browser CORS requires HTTPS for remote host matching. Structured EYRA failures no longer log provider identifiers. Staging login rechecks the sign-in location before each credential and submission. The directory suite now exercises skip links and rejects console errors, unsuccessful documents and route error fallbacks.

## Blocked | Exact staging prerequisites

1. Obtain owner approval for a disposable database, a write window and teardown. Check the project and branch independently. The current EYLO default branch reports MIGRATIONS_FAILED. The inactive unrelated project and production are forbidden. Never infer schema state from the branch label.
2. Follow the [provisioning and rollback guide](hosted-acceptance-20261221.md#staging-setup-and-rollback). Compare all 54 migration entries, resolve the known divergent fingerprint and review the six exclusions before any authorized replay. Disable scheduled network effects, capture a backup and test restoration separately. Stop on drift or failed cleanup.
3. Populate [Preview settings](../../config/preview.env.example) privately on the candidate branch only. Supply only the required fields. Do not copy production values or enable its proxy. Verify the deployment ID, immutable HTTPS URL, commit and READY state directly in Vercel. A canceled build cannot serve as evidence.
4. Configure [runner settings](../../config/acceptance.env.example) outside the checkout. Use separate owner and outsider accounts, two owner sessions, synthetic private records, a dedicated host and guest, isolated meeting credentials and a non-delivering mail sink. Do not submit production credentials or enable real mail. Run `node scripts/preview-preflight.mjs` before using browser state. Check security headers, cookie attributes, CSRF, redirects, SPA reloads, missing routes and API denials on the same origin.
5. The six blocked suites are learn, quiz-generator, time-tracker, native-meetings, eylo-2030 and supabase-project-concurrency under tests/e2e-*.mjs. Mutation flags remain unset. Obtain independent approval before any writes. Confirm browser/session teardown and fixture deletion even after failure. Record no private inputs or page contents.
6. Verify signup, login, refresh, expiry, logout, recovery with expired and mismatched links, direct foreign navigation, concurrent edits, deletion and subsequent login denial. Inspect grants, RLS, Storage objects and private caches from both accounts.
7. For EYRA use an isolated budget, test key, explicit model and independent human reviewers. Freeze queries, source passages and citation identifiers before scoring. Separately record evidence, model inference, uncertainty and adjudicated disagreements. Test duplicate submissions, deadline and cancellation, malformed streams, rate limits and quota reconciliation. Synthetic vectors and fixture responses do not verify scientific quality.
8. For Stripe follow the [test-only checklist](hosted-acceptance-20261221.md#stripe-test-plan-blocked). Independently verify account, test price IDs and webhook secret. Include wrong mode, tampered signatures, duplicates, replay order, payment failure and entitlement revocation. No actual charge, real customer contact or live webhook is permitted.
9. On rollback stop the candidate, isolate failed fixtures, restore only the disposable target, revoke test sessions and repeat provenance and cross-owner checks. Never promote or rewrite production to recover test data.

## Locally verified only | Commands and coverage

Run `npm ci`, `npm ls --all`, `npm outdated --json`, `npm audit --json`, `npm run check`, `actionlint -no-color`, `node scripts/audit-product-inventory.mjs`, `npm run db:review-plan`, `npm run db:reconcile-manifest` and `node scripts/integration/check-local-pglite.mjs` with the local PGlite installation. Set EYLO_DIRECTORY_ROUTES=1 for `node tests/e2e-products.mjs`. Run build-based suites sequentially without bypassing Vite locks. The final evidence index links individual browser commands, warnings and gate exits.

The acceptance dimensions below must be evaluated separately. A checked host establishes navigation only. A named assertion establishes only its own behavior. For every product, all other dimensions remain **Blocked** until backed by product-specific receipts. These include authentication, primary action, API, loading, empty, retry, failure, cancellation, reload, keyboard, mobile, console, foreign-owner denial and cleanup. Full functional acceptance needs all applicable dimensions. Long-session memory and live performance are unverified.

## Product inventory and hosted matrix

The [source matrix](../integration/product-matrix.json) lists source and test files. Each row gives the directory target and project suffix where applicable. Hosted route, shell, functional, authenticated and provider-backed evidence are all **Blocked** by the missing isolated deployment and associated access. See the PR verification index for observed local results.

ID | Product | Host | Project suffix | Source files | Test files | Hosted
---:|---|---|---|---:|---:|---
1 | EYLO Life | `/life` | Not applicable | 5 | 2 | Blocked
2 | EYLO Calendar | `/calendar` | Not applicable | 2 | 1 | Blocked
3 | EYLO Notes | `/notes` | Not applicable | 2 | 1 | Blocked
4 | EYLO Spaces | `/tools/spaces` | Not applicable | 4 | 4 | Blocked
5 | EYLO Memory | `/tools/memory` | Not applicable | 4 | 4 | Blocked
6 | EYLO Notifications | `/notifications` | Not applicable | 11 | 5 | Blocked
7 | EYLO Personal Dashboard | `/home` | Not applicable | 2 | 1 | Blocked
8 | EYLO Learn | `/learn` | Not applicable | 2 | 2 | Blocked
9 | EYLO Study Planner | `/study-planner` | Not applicable | 1 | 1 | Blocked
10 | EYLO Flashcards | `/flashcards` | Not applicable | 2 | 1 | Blocked
11 | EYLO Quiz Generator | `/quiz-generator` | Not applicable | 1 | 1 | Blocked
12 | EYLO Skills | `/tools/skills` | Not applicable | 4 | 4 | Blocked
13 | EYLO Career | `/workspace/careers` | Not applicable | 8 | 2 | Blocked
14 | EYLO CV Builder | `/cv-builder` | Not applicable | 3 | 1 | Blocked
15 | EYLO Interview Simulator | `/tools/interview` | Not applicable | 4 | 4 | Blocked
16 | EYLO Files | `/files` | Not applicable | 3 | 1 | Blocked
17 | EYLO Create | `/documents/new` | Not applicable | 1 | 1 | Blocked
18 | EYLO Document Editor | `/documents/new` | Not applicable | 1 | 1 | Blocked
19 | EYLO Presentations | `/pitchdeck` | Not applicable | 1 | 7 | Blocked
20 | EYLO Spreadsheets | `/tools/spreadsheets` | Not applicable | 4 | 4 | Blocked
21 | EYLO Universal Search | `/workspace/search` | Not applicable | 4 | 1 | Blocked
22 | EYLO Translate | `/tools/translate` | Not applicable | 4 | 5 | Blocked
23 | EYLO Knowledge Graph | `/knowledge-graph` | Not applicable | 3 | 1 | Blocked
24 | EYLO Agent | `/home?eyra=open` | Not applicable | 4 | 4 | Blocked
25 | EYLO Workflow Builder | `/tools/workflows` | Not applicable | 4 | 4 | Blocked
26 | EYLO Automations | `/automations` | Not applicable | 5 | 4 | Blocked
27 | EYLO Research Radar | `/radar` | Not applicable | 2 | 6 | Blocked
28 | EYLO Voice | `/labs/voice` | Not applicable | 1 | 1 | Blocked
29 | EYLO Smart Import | `/workspace/careers` | Not applicable | 1 | 1 | Blocked
30 | EYLO AI Verification | `/tools/evidence-ledger` | `?tab=evidence` | 2 | 2 | Blocked
31 | EYLO Export Center | `/settings` | Not applicable | 4 | 5 | Blocked
32 | EYLO Teams | `/collaboration/teams` | Not applicable | 3 | 4 | Blocked
33 | EYLO Meetings AI | `/meetings` | Not applicable | 3 | 5 | Blocked
34 | EYLO Connect | `/collaboration/connect` | Not applicable | 3 | 4 | Blocked
35 | EYLO Community | `/collaboration/community` | Not applicable | 3 | 4 | Blocked
36 | EYLO Discover | `/search` | Not applicable | 6 | 19 | Blocked
37 | EYLO Studio | `/tools/studio` | Not applicable | 4 | 4 | Blocked
38 | EYLO Activity History | `/activity` | Not applicable | 1 | 1 | Blocked
39 | EYLO Admin Operations | `/tools/admin` | Not applicable | 3 | 4 | Blocked
40 | EYLO Feature Health | `/foryou` | Not applicable | 1 | 3 | Blocked
41 | EYLO Auto-Save | `/notes` | Not applicable | 2 | 1 | Blocked
42 | EYLO Self-Healing | `/tools/self-healing` | Not applicable | 3 | 4 | Blocked
43 | EYLO Offline | `/offline` | Not applicable | 3 | 4 | Blocked
44 | EYLO Accessibility | `/home` | Not applicable | 2 | 2 | Blocked
45 | EYLO Onboarding | `/home` | Not applicable | 3 | 1 | Blocked
46 | EYLO Feedback | `/collaboration/feedback` | Not applicable | 3 | 4 | Blocked
47 | EYLO AI Workspace Command Center | `/home?eyra=open` | Not applicable | 2 | 2 | Blocked
48 | Evidence Ledger | `/tools/evidence-ledger` | `?tab=evidence` | 2 | 1 | Blocked
49 | Research Reproducibility Studio | `/tools/reproducibility` | `?tab=reproducibility` | 2 | 1 | Blocked
50 | Research Collaboration Matcher | `/researchers` | Not applicable | 4 | 2 | Blocked
51 | Academic Writing Assistant | `/tools/evidence-ledger` | `?tab=evidence` | 1 | 2 | Blocked
52 | Methodology Coach | `/tools/methodology` | Not applicable | 3 | 4 | Blocked
53 | Peer Review Workspace | `/collaboration/peer-review` | Not applicable | 3 | 5 | Blocked
54 | Project Intelligence | `/tools/project-intelligence` | `?tab=intelligence` | 3 | 15 | Blocked
55 | Knowledge Timeline | `/tools/project-timeline` | `?tab=timeline` | 1 | 14 | Blocked
56 | Decision Workspace | `/tools/decisions` | `/decisions` | 2 | 1 | Blocked
57 | Research-to-Product Studio | `/tools/project-overview` | `?tab=overview` | 2 | 16 | Blocked
58 | Research Intelligence | `/search` | Not applicable | 4 | 18 | Blocked
59 | Thesis Studio | `/tools/thesis-studio` | `/thesis` | 4 | 3 | Blocked
60 | Experiment Lab | `/tools/experiments` | `/research/experiments` | 2 | 3 | Blocked
61 | Business Intelligence | `/tools/business` | Not applicable | 3 | 4 | Blocked
62 | Literature Review Studio | `/literature-review` | Not applicable | 3 | 2 | Blocked
63 | Citation Network | `/knowledge-graph` | Not applicable | 2 | 1 | Blocked
64 | Research Ethics | `/tools/ethics` | Not applicable | 3 | 4 | Blocked
65 | Scientific Figures | `/labs/data` | Not applicable | 4 | 5 | Blocked
66 | Research Journal | `/tools/journal` | `/research/journal` | 2 | 3 | Blocked
67 | Academic Supervisor | `/researchers` | Not applicable | 4 | 2 | Blocked
68 | Conference Hub | `/tools/conferences` | Not applicable | 4 | 4 | Blocked
69 | Publication Tracker | `/tools/publications` | `/research/publications` | 2 | 3 | Blocked
70 | Research Budget | `/tools/research-budget` | `/budget` | 3 | 2 | Blocked
71 | Smart Forms | `/tools/forms` | Not applicable | 3 | 4 | Blocked
72 | Survey Analytics | `/labs/data` | Not applicable | 4 | 5 | Blocked
73 | Data Catalog | `/labs/data` | Not applicable | 4 | 3 | Blocked
74 | Project Templates | `/projects` | Not applicable | 1 | 14 | Blocked
75 | Time Tracker | `/time-tracker` | Not applicable | 2 | 1 | Blocked
76 | API & Developer Hub | `/tools/developer` | Not applicable | 3 | 4 | Blocked
77 | Institutional Portal | `/institution` | Not applicable | 1 | 1 | Blocked

# EYLO update review, 21 December 2026

**NO-GO for production.** Based on [main at 585ca1c0](https://github.com/panagiotagrosdouli/eyloai/commit/585ca1c06ffef916b062cbfe2162c9455d9c9e7b). No PR was incorporated. No hosted database changes, payment operations or live provider acceptance.

## Changelog

- [Upgrade Node, React, Router, Vite, TypeScript and Playwright and limit bundled roadmap metadata](https://github.com/panagiotagrosdouli/eyloai/commit/2bb24220419aba5e8ce4a0df1be0c7d548c81c60)
- [Pin reviewed action releases and Node 24.24 in the five PR workflows](https://github.com/panagiotagrosdouli/eyloai/commit/490d1045f985fde127573d465a6e05b97f49e8f6)
- [Refresh compatible transitive dependencies in the npm lock](https://github.com/panagiotagrosdouli/eyloai/commit/562da3dd7278b2815e2e623375aafef513de999c)
- [Enforce EYRA input and usage limits and bound retries to the original deadline](https://github.com/panagiotagrosdouli/eyloai/commit/e10b887b240cee6d1fa07a0cacb2096635a168c2)
- [Classify private browser inputs and run the database output test on Windows](https://github.com/panagiotagrosdouli/eyloai/commit/efe950c679d08cb4cf0f08925b62c2e7da2f44c9)
- [Improve route recovery and focus, check product hosts and restrict browser framing](https://github.com/panagiotagrosdouli/eyloai/commit/18aafbf2b22dbd58440021bb7be3b544c707cc7a)
- [Reject mismatched identities, expired renewals and foreign recovery targets](https://github.com/panagiotagrosdouli/eyloai/commit/43c5cf27fab0690c289e54c7b602920a6328a8aa)
- Updated the architecture, setup, environment inventory, deployment checks and this release report.

Node 24.24.0, Vite 8.4.5, React and DOM 19.3.1, React Leaflet 5, Router 7.18.8, TypeScript 7.1.2, Playwright 1.66.1, Supabase JS 2.120.1 and React Hooks lint plugin 7.1.1. The five PR workflows pin checkout 7.0.1, setup-node 7.2.0 and, where used, upload-artifact 7.0.2 by SHA. The six other workflows retain their existing operational contracts.

Eight direct updates remain in the npm inventory. ESLint and @eslint/js stay on 9.39.5 because the React plugin peer range excludes 10. Node types follow runtime 24. Keep the existing Tailwind, Framer Motion, Stripe React, Three and LiveKit server versions pending separate styling, rendering, billing and meeting compatibility checks. No forced peer overrides.

## Verification scope

Local npm clean install, dependency tree and audit succeeded with zero reported vulnerabilities. Actionlint 1.7.12 passed. Local PGlite replayed 48 of 54 SQL files and passed 21 suites plus upgrade/rollback, schema drift and backend contract checks. The [plan](../../scripts/review-migration-plan.mjs) excludes six historical migrations involving legacy prerequisites, smoke data, scheduled external effects or uniqueness. Reconciliation reports 18 exact matches and one known divergence among 19 prior fingerprints. Local tests exercise ownership, cross-account isolation and deletion with synthetic data. They cannot establish hosted grants, storage policies, email delivery or recoverability.

## Release blockers

- Obtain a verified nonproduction target and separate authorization before hosted writes. Reconcile migration history, grants, RLS, storage isolation, rollback, Auth recovery, deletion and multi-user concurrency on that target.
- Authenticated learn, quiz generator, time tracker, native meetings, EYLO 2030 and Supabase project concurrency scripts lack approved test credentials or targets. No hosted browser acceptance.
- Live EYRA quota, cost controls, upstream discovery availability, streaming and evidence quality require independent verification. Deterministic relevance cases do not replace human judgments.
- Require green CI, exact deployment SHA, environment validation, both release gates and product-level acceptance evidence before promotion. Local build output is unstamped. No production smoke or billing validation.

## Open work reviewed

Inventory and file-path comparison at branch preparation time, without an exhaustive line review of every proposed patch. A shared path indicates possible overlap. A PR can still conflict semantically without sharing files.

PR | Shared paths
---|---:
[#1440](https://github.com/panagiotagrosdouli/eyloai/pull/1440) | 6
[#1437](https://github.com/panagiotagrosdouli/eyloai/pull/1437) | 0
[#1036](https://github.com/panagiotagrosdouli/eyloai/pull/1036) | 0
[#898](https://github.com/panagiotagrosdouli/eyloai/pull/898) | 0
[#814](https://github.com/panagiotagrosdouli/eyloai/pull/814) | 2
[#782](https://github.com/panagiotagrosdouli/eyloai/pull/782) | 3
[#660](https://github.com/panagiotagrosdouli/eyloai/pull/660) | 4
[#627](https://github.com/panagiotagrosdouli/eyloai/pull/627) | 2
[#621](https://github.com/panagiotagrosdouli/eyloai/pull/621) | 0
[#619](https://github.com/panagiotagrosdouli/eyloai/pull/619) | 0
[#597](https://github.com/panagiotagrosdouli/eyloai/pull/597) | 0
[#528](https://github.com/panagiotagrosdouli/eyloai/pull/528) | 2
[#490](https://github.com/panagiotagrosdouli/eyloai/pull/490) | 1
[#473](https://github.com/panagiotagrosdouli/eyloai/pull/473) | 2
[#471](https://github.com/panagiotagrosdouli/eyloai/pull/471) | 0
[#400](https://github.com/panagiotagrosdouli/eyloai/pull/400) | 0
[#393](https://github.com/panagiotagrosdouli/eyloai/pull/393) | 3
[#391](https://github.com/panagiotagrosdouli/eyloai/pull/391) | 3
[#390](https://github.com/panagiotagrosdouli/eyloai/pull/390) | 0
[#387](https://github.com/panagiotagrosdouli/eyloai/pull/387) | 0
[#386](https://github.com/panagiotagrosdouli/eyloai/pull/386) | 0
[#384](https://github.com/panagiotagrosdouli/eyloai/pull/384) | 3
[#331](https://github.com/panagiotagrosdouli/eyloai/pull/331) | 4
[#318](https://github.com/panagiotagrosdouli/eyloai/pull/318) | 0
[#315](https://github.com/panagiotagrosdouli/eyloai/pull/315) | 0
[#311](https://github.com/panagiotagrosdouli/eyloai/pull/311) | 0
[#210](https://github.com/panagiotagrosdouli/eyloai/pull/210) | 3
[#209](https://github.com/panagiotagrosdouli/eyloai/pull/209) | 3
[#203](https://github.com/panagiotagrosdouli/eyloai/pull/203) | 2
[#199](https://github.com/panagiotagrosdouli/eyloai/pull/199) | 3
[#197](https://github.com/panagiotagrosdouli/eyloai/pull/197) | 3
[#141](https://github.com/panagiotagrosdouli/eyloai/pull/141) | 0
[#117](https://github.com/panagiotagrosdouli/eyloai/pull/117) | 1
[#93](https://github.com/panagiotagrosdouli/eyloai/pull/93) | 0
[#91](https://github.com/panagiotagrosdouli/eyloai/pull/91) | 0
[#90](https://github.com/panagiotagrosdouli/eyloai/pull/90) | 0
[#89](https://github.com/panagiotagrosdouli/eyloai/pull/89) | 0

Open issues reviewed by title and description: [#1242](https://github.com/panagiotagrosdouli/eyloai/issues/1242), [#1235](https://github.com/panagiotagrosdouli/eyloai/issues/1235), [#1217](https://github.com/panagiotagrosdouli/eyloai/issues/1217), [#1210](https://github.com/panagiotagrosdouli/eyloai/issues/1210), [#1059](https://github.com/panagiotagrosdouli/eyloai/issues/1059), [#599](https://github.com/panagiotagrosdouli/eyloai/issues/599), [#573](https://github.com/panagiotagrosdouli/eyloai/issues/573), [#507](https://github.com/panagiotagrosdouli/eyloai/issues/507), [#506](https://github.com/panagiotagrosdouli/eyloai/issues/506), [#462](https://github.com/panagiotagrosdouli/eyloai/issues/462), [#309](https://github.com/panagiotagrosdouli/eyloai/issues/309), [#295](https://github.com/panagiotagrosdouli/eyloai/issues/295), [#291](https://github.com/panagiotagrosdouli/eyloai/issues/291), [#159](https://github.com/panagiotagrosdouli/eyloai/issues/159), [#84](https://github.com/panagiotagrosdouli/eyloai/issues/84), [#83](https://github.com/panagiotagrosdouli/eyloai/issues/83), [#82](https://github.com/panagiotagrosdouli/eyloai/issues/82), [#81](https://github.com/panagiotagrosdouli/eyloai/issues/81). Monitoring retry and mixed-prefix paper handling have regression coverage. Issue closure and external acceptance remain separate.

## Product browser inventory

Synthetic Chromium run with directory coverage enabled. All 82 directory routes and 11 project destinations were exercised. Counts below are file references per matrix record. A host may serve several features. Visiting it establishes navigation only. See the [matrix](../integration/product-matrix.json) for exact sources and [browser suite](../../tests/e2e-products.mjs) for asserted workflows.

ID | Product | Observed host | Sources | Test files
---:|---|---|---:|---:
1 | EYLO Life | `/life` | 5 | 2
2 | EYLO Calendar | `/calendar` | 2 | 1
3 | EYLO Notes | `/notes` | 2 | 1
4 | EYLO Spaces | `/tools/spaces` | 4 | 4
5 | EYLO Memory | `/tools/memory` | 4 | 4
6 | EYLO Notifications | `/notifications` | 11 | 5
7 | EYLO Personal Dashboard | `/home` | 2 | 1
8 | EYLO Learn | `/learn` | 2 | 2
9 | EYLO Study Planner | `/study-planner` | 1 | 1
10 | EYLO Flashcards | `/flashcards` | 2 | 1
11 | EYLO Quiz Generator | `/quiz-generator` | 1 | 1
12 | EYLO Skills | `/tools/skills` | 4 | 4
13 | EYLO Career | `/workspace/careers` | 8 | 2
14 | EYLO CV Builder | `/cv-builder` | 3 | 1
15 | EYLO Interview Simulator | `/tools/interview` | 4 | 4
16 | EYLO Files | `/files` | 3 | 1
17 | EYLO Create | `/documents/new` | 1 | 1
18 | EYLO Document Editor | `/documents/new` | 1 | 1
19 | EYLO Presentations | `/pitchdeck` | 1 | 7
20 | EYLO Spreadsheets | `/tools/spreadsheets` | 4 | 4
21 | EYLO Universal Search | `/workspace/search` | 4 | 1
22 | EYLO Translate | `/tools/translate` | 4 | 5
23 | EYLO Knowledge Graph | `/knowledge-graph` | 3 | 1
24 | EYLO Agent | `/home?eyra=open` | 4 | 4
25 | EYLO Workflow Builder | `/tools/workflows` | 4 | 4
26 | EYLO Automations | `/automations` | 5 | 4
27 | EYLO Research Radar | `/radar` | 2 | 6
28 | EYLO Voice | `/labs/voice` | 1 | 1
29 | EYLO Smart Import | `/workspace/careers` | 1 | 1
30 | EYLO AI Verification | `/tools/evidence-ledger` | 2 | 2
31 | EYLO Export Center | `/settings` | 4 | 5
32 | EYLO Teams | `/collaboration/teams` | 3 | 4
33 | EYLO Meetings AI | `/meetings` | 3 | 5
34 | EYLO Connect | `/collaboration/connect` | 3 | 4
35 | EYLO Community | `/collaboration/community` | 3 | 4
36 | EYLO Discover | `/search` | 6 | 19
37 | EYLO Studio | `/tools/studio` | 4 | 4
38 | EYLO Activity History | `/activity` | 1 | 1
39 | EYLO Admin Operations | `/tools/admin` | 3 | 4
40 | EYLO Feature Health | `/foryou` | 1 | 3
41 | EYLO Auto-Save | `/notes` | 2 | 1
42 | EYLO Self-Healing | `/tools/self-healing` | 3 | 4
43 | EYLO Offline | `/offline` | 3 | 4
44 | EYLO Accessibility | `/home` | 2 | 2
45 | EYLO Onboarding | `/home` | 3 | 1
46 | EYLO Feedback | `/collaboration/feedback` | 3 | 4
47 | EYLO AI Workspace Command Center | `/home?eyra=open` | 2 | 2
48 | Evidence Ledger | `/tools/evidence-ledger` | 2 | 1
49 | Research Reproducibility Studio | `/tools/reproducibility` | 2 | 1
50 | Research Collaboration Matcher | `/researchers` | 4 | 2
51 | Academic Writing Assistant | `/tools/evidence-ledger` | 1 | 2
52 | Methodology Coach | `/tools/methodology` | 3 | 4
53 | Peer Review Workspace | `/collaboration/peer-review` | 3 | 5
54 | Project Intelligence | `/tools/project-intelligence` | 3 | 15
55 | Knowledge Timeline | `/tools/project-timeline` | 1 | 14
56 | Decision Workspace | `/tools/decisions` | 2 | 1
57 | Research-to-Product Studio | `/tools/project-overview` | 2 | 16
58 | Research Intelligence | `/search` | 4 | 18
59 | Thesis Studio | `/tools/thesis-studio` | 4 | 3
60 | Experiment Lab | `/tools/experiments` | 2 | 3
61 | Business Intelligence | `/tools/business` | 3 | 4
62 | Literature Review Studio | `/literature-review` | 3 | 2
63 | Citation Network | `/knowledge-graph` | 2 | 1
64 | Research Ethics | `/tools/ethics` | 3 | 4
65 | Scientific Figures | `/labs/data` | 4 | 5
66 | Research Journal | `/tools/journal` | 2 | 3
67 | Academic Supervisor | `/researchers` | 4 | 2
68 | Conference Hub | `/tools/conferences` | 4 | 4
69 | Publication Tracker | `/tools/publications` | 2 | 3
70 | Research Budget | `/tools/research-budget` | 3 | 2
71 | Smart Forms | `/tools/forms` | 3 | 4
72 | Survey Analytics | `/labs/data` | 4 | 5
73 | Data Catalog | `/labs/data` | 4 | 3
74 | Project Templates | `/projects` | 1 | 14
75 | Time Tracker | `/time-tracker` | 2 | 1
76 | API & Developer Hub | `/tools/developer` | 3 | 4
77 | Institutional Portal | `/institution` | 1 | 1

## Local check results

On Node 24.24.0, `npm run check` passed import resolution, typecheck, lint, 3,290 tests (0 failed, 0 skipped) and the production build. Largest minified chunk 597.9 KiB, gzip 156.0 KiB, ceiling 683.6 KiB. Vite reports an ineffective dynamic import of the auth module. Deterministic relevance passed 5/5 plus the DOI suffix case. See the accompanying PR for final browser and CI status.

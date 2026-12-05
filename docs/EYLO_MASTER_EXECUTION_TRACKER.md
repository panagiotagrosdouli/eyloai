# EYLO Master Execution Tracker

Last updated: **2026-12-05 (Europe/Athens)**
Repository: `panagiotagrosdouli/eyloai`
Current remote `main`: `5b77886ff119160395e15f262158dd6fd4e80d9e`
Status vocabulary: `PARTIAL` means implementation exists but complete product acceptance is not established. `NOT RUN` is not a pass. No product below is represented as production-ready.

## Resume here

This is the current cross-session handover. The older [PRODUCT_IMPLEMENTATION_TRACKER.md](PRODUCT_IMPLEMENTATION_TRACKER.md) is the original detailed 77-product audit (dated 2026-11-14); [FULL_PLATFORM_IMPLEMENTATION_TRACKER.md](FULL_PLATFORM_IMPLEMENTATION_TRACKER.md) contains the incremental product evidence. Their historical results are not fresh acceptance. The machine-readable [product matrix](integration/product-matrix.json) records an earlier audited main commit (`efbb072…`), so it is inventory and inherited evidence, not proof that every route or product was re-audited on current main.

Current work is concentrated on five reviewable changes: Research Data Lab statistics PRs #822 → #824 → #825 → #826, plus independent tools-directory PR #829. Exact-head status and boundaries are below. No code from these open PRs is in `main` yet.

## Current execution increment

### Research Data Lab

The candidate stack adds one-sample and paired Student t-tests, independent Student/Welch tests (Welch default), descriptive Spearman correlation, and classical one-way ANOVA with effect sizes. Calculations are browser-local. The UI discloses assumptions and interpretive limits; aggregate exports omit source rows and apply formula protection and minimum-cell suppression. SciPy 1.17 reference checks cover the implemented t-tests and ANOVA; Spearman remains descriptive and does not report inferential p-values. The ANOVA increment does not include post-hoc comparisons or assumption tests.

**Local evidence:** `npm run check` passed on the exact candidate tree `574c0dc37441e0573cf9ba5fdbda5edad1787c61`, which matches remote #826 head `0de205759349b29a670fdb171a60a11eee5d7733`. This runs import checks, both TypeScript projects, ESLint, all Node tests, production build and the configured chunk budget. The focused current-stack suite passed 17/17 tests. This is local evidence, not staging or production acceptance.

### Tools directory

PR #829 adds account-keyed, current-device favorites and recent tools (capped at eight), category-based recommendations with an explanation, stale-slug filtering, deletion cleanup, and a route-integrity regression test for every directory link. The user journey is covered by hosted Product Quality. Local Playwright could not run because Chromium is absent in this workspace; hosted browser evidence is available for the exact PR head.

## Active PR stack

All five PRs below are open, mergeable and ready for review as of this update. “Product Quality” is the repository's hosted broad browser/product workflow. Vercel's failure is a daily build-rate limit, not a reported source build failure; no paid upgrade was attempted.

| Order | PR / exact head | Base | Exact-head verification | Preview / boundary |
| --- | --- | --- | --- | --- |
| 1 | [#822](https://github.com/panagiotagrosdouli/eyloai/pull/822) `37417a561defc29cf583efafac92363adb25eff9` | `main` `5b77886` | Build, EYLO Quality Gate, Product Quality, disposable PostgreSQL schema preflight passed. | Vercel Preview blocked by free daily deployment limit. |
| 2 | [#824](https://github.com/panagiotagrosdouli/eyloai/pull/824) `3d1e9b6587457b01dd345a3cc12b7287b3081354` | #822 head | Product Quality passed. The exact diff is six Data Lab files. | Vercel Preview successful at last check. |
| 3 | [#825](https://github.com/panagiotagrosdouli/eyloai/pull/825) `89229327334923f8b52ea605b5d9f903568f243d` | #824 head | Product Quality passed. The exact diff is three Spearman files. | Vercel Preview blocked by free daily deployment limit. |
| 4 | [#826](https://github.com/panagiotagrosdouli/eyloai/pull/826) `0de205759349b29a670fdb171a60a11eee5d7733` | #825 head | Product Quality and disposable PostgreSQL schema preflight passed. Exact diff is five ANOVA files. | Vercel Preview blocked by free daily deployment limit. |
| Independent | [#829](https://github.com/panagiotagrosdouli/eyloai/pull/829) `dce91d03c11dac8ee7c59a847a19e9d01c2b087d` | `main` `5b77886` | Product Quality passed; includes authenticated directory browser coverage. | Vercel Preview blocked by free daily deployment limit. |

Merged prerequisites on current main: #821 (expanded descriptive statistics) and #828 (owner-isolated, paginated project chooser). #821 and #828 were already merged before this handover update. The five feature PRs remain unmerged. This tracker is proposed separately in documentation-only [PR #830](https://github.com/panagiotagrosdouli/eyloai/pull/830).

## Open PR recovery

The inventory was captured immediately before opening documentation PR #830. At that snapshot GitHub reported **45 open PRs**: **19 ready**, **26 draft**, **38 not mergeable**. PR #830 is the additional documentation-only tracker PR. The all-PR inventory and paginated changed-file lists were retrieved. This is a metadata/scope triage, not a full line-by-line code/security review of every legacy patch.

High-risk stale candidates need isolated rebase and code review before any integration:

| PR | Current state relative to `main` | Next action |
| --- | --- | --- |
| #814 | Draft, conflicts; 56 main commits behind; 26 changed files; no pull-request run on exact head. | Keep draft; rebase/review design assets, landing/auth/layout changes and final browser evidence. |
| #660 | Not mergeable; 514 main commits behind; 108 files. | Do not merge as a bundle. Inventory feature value and split/rebase only still-needed changes. |
| #627 | Not mergeable; 664 commits behind; 39 files. | Preserve scientific evaluation/grant work for review; do not use the stale branch as an integration base. |
| #619 | Not mergeable; 828 commits behind; one changed data file. | Verify provenance and whether this feed data is still needed before replacing or closing. |
| #597 | Not mergeable; 829 commits behind; 13 files; historical checks passed only on its old head. | Revalidate storage acceptance scripts and release probes against current safety policy before reuse. |
| #621, #93 | GitHub says mergeable, but each targets another non-main branch. | Review their full dependency chain separately; not part of the current ready stack. |
| Legacy release/security clusters (#197–#210 and others) | Many overlaps across `package.json`, app/layout, APIs, auth, discovery and tests; most are not mergeable. | Do not bulk-merge. Group by still-needed outcome, inspect current main for already-integrated behavior, then prepare narrow replacements. |

The 45-PR file inventory exposed substantial overlap; mergeability alone is not evidence that a patch is still needed or safe.

## All 77 registered products

The canonical 77-product registry below is inherited from the earlier audit and machine matrix. Every row remains **PARTIAL**. The status column reflects that existing inventory classification; it does not claim a fresh workflow test in this increment. Route entries are registered frontend paths, not proof each route works. Per-product implementation and known remaining acceptance are in the linked source trackers and JSON matrix.

| ID | Registered product | Registered frontend route(s) | Status |
| ---: | --- | --- | --- |
| 1 | EYLO Life | /life, /life/goals, /habits | PARTIAL |
| 2 | EYLO Calendar | /calendar | PARTIAL |
| 3 | EYLO Notes | /notes | PARTIAL |
| 4 | EYLO Spaces | /tools, /tools/:tool, /projects/:id/workbench/:tool | PARTIAL |
| 5 | EYLO Memory | /tools, /tools/:tool | PARTIAL |
| 6 | EYLO Notifications | /notifications | PARTIAL |
| 7 | EYLO Personal Dashboard | /home, /search | PARTIAL |
| 8 | EYLO Learn | /learn | PARTIAL |
| 9 | EYLO Study Planner | /study-planner | PARTIAL |
| 10 | EYLO Flashcards | /flashcards | PARTIAL |
| 11 | EYLO Quiz Generator | /quiz-generator | PARTIAL |
| 12 | EYLO Skills | /tools, /tools/:tool, /projects/:id/workbench/:tool | PARTIAL |
| 13 | EYLO Career | /workspace/careers, /labs/professional-path, /careers | PARTIAL |
| 14 | EYLO CV Builder | /profile | PARTIAL |
| 15 | EYLO Interview Simulator | /tools, /tools/:tool, /projects/:id/workbench/:tool | PARTIAL |
| 16 | EYLO Files | /files | PARTIAL |
| 17 | EYLO Create | /documents/new, /documents/:id | PARTIAL |
| 18 | EYLO Document Editor | /documents/new, /documents/:id | PARTIAL |
| 19 | EYLO Presentations | /pitchdeck | PARTIAL |
| 20 | EYLO Spreadsheets | /tools, /tools/:tool | PARTIAL |
| 21 | EYLO Universal Search | /workspace/search | PARTIAL |
| 22 | EYLO Translate | /tools, /tools/:tool | PARTIAL |
| 23 | EYLO Knowledge Graph | /knowledge-graph | PARTIAL |
| 24 | EYLO Agent | No registered frontend route | PARTIAL |
| 25 | EYLO Workflow Builder | /tools, /tools/:tool, /projects/:id/workbench/:tool | PARTIAL |
| 26 | EYLO Automations | /tools, /tools/:tool, /projects/:id/workbench/:tool | PARTIAL |
| 27 | EYLO Research Radar | /radar | PARTIAL |
| 28 | EYLO Voice | /labs/voice | PARTIAL |
| 29 | EYLO Smart Import | No registered frontend route | PARTIAL |
| 30 | EYLO AI Verification | No registered frontend route | PARTIAL |
| 31 | EYLO Export Center | /account-deletion, /settings | PARTIAL |
| 32 | EYLO Teams | /tools, /tools/:tool, /collaboration/:tool | PARTIAL |
| 33 | EYLO Meetings AI | /meetings | PARTIAL |
| 34 | EYLO Connect | /tools, /tools/:tool, /collaboration/:tool | PARTIAL |
| 35 | EYLO Community | /tools, /tools/:tool, /collaboration/:tool | PARTIAL |
| 36 | EYLO Discover | /home, /search, /foryou, /discover | PARTIAL |
| 37 | EYLO Studio | /tools, /tools/:tool, /projects/:id/workbench/:tool | PARTIAL |
| 38 | EYLO Activity History | /activity | PARTIAL |
| 39 | EYLO Admin Operations | /tools, /tools/:tool | PARTIAL |
| 40 | EYLO Feature Health | No registered frontend route | PARTIAL |
| 41 | EYLO Auto-Save | /notes | PARTIAL |
| 42 | EYLO Self-Healing | /tools, /tools/:tool | PARTIAL |
| 43 | EYLO Offline | /offline | PARTIAL |
| 44 | EYLO Accessibility | No registered frontend route | PARTIAL |
| 45 | EYLO Onboarding | No registered frontend route | PARTIAL |
| 46 | EYLO Feedback | /tools, /tools/:tool, /collaboration/:tool | PARTIAL |
| 47 | EYLO AI Workspace Command Center | No registered frontend route | PARTIAL |
| 48 | Evidence Ledger | /projects/:id | PARTIAL |
| 49 | Research Reproducibility Studio | No registered frontend route | PARTIAL |
| 50 | Research Collaboration Matcher | /researchers, /labs/team | PARTIAL |
| 51 | Academic Writing Assistant | /projects/:id | PARTIAL |
| 52 | Methodology Coach | /tools, /tools/:tool, /projects/:id/workbench/:tool | PARTIAL |
| 53 | Peer Review Workspace | /tools, /tools/:tool, /collaboration/:tool | PARTIAL |
| 54 | Project Intelligence | /projects/:id | PARTIAL |
| 55 | Knowledge Timeline | /projects/:id | PARTIAL |
| 56 | Decision Workspace | /projects/:id/decisions | PARTIAL |
| 57 | Research-to-Product Studio | /projects/:id, /pitchdeck | PARTIAL |
| 58 | Research Intelligence | /home, /search, /research-gaps | PARTIAL |
| 59 | Thesis Studio | /projects/:id/thesis | PARTIAL |
| 60 | Experiment Lab | /projects/:id/research/:workspace | PARTIAL |
| 61 | Business Intelligence | /tools, /tools/:tool | PARTIAL |
| 62 | Literature Review Studio | /literature-review | PARTIAL |
| 63 | Citation Network | /knowledge-graph | PARTIAL |
| 64 | Research Ethics | /tools, /tools/:tool, /projects/:id/workbench/:tool | PARTIAL |
| 65 | Scientific Figures | /labs/data | PARTIAL |
| 66 | Research Journal | /projects/:id/research/:workspace | PARTIAL |
| 67 | Academic Supervisor | /researchers, /meetings | PARTIAL |
| 68 | Conference Hub | /tools, /tools/:tool, /projects/:id/workbench/:tool | PARTIAL |
| 69 | Publication Tracker | /projects/:id/research/:workspace | PARTIAL |
| 70 | Research Budget | /projects/:id/budget | PARTIAL |
| 71 | Smart Forms | /tools, /tools/:tool, /projects/:id/workbench/:tool | PARTIAL |
| 72 | Survey Analytics | /labs/data | PARTIAL |
| 73 | Data Catalog | /labs/data | PARTIAL |
| 74 | Project Templates | No registered frontend route | PARTIAL |
| 75 | Time Tracker | /time-tracker | PARTIAL |
| 76 | API & Developer Hub | /tools, /tools/:tool | PARTIAL |
| 77 | Institutional Portal | /institution | PARTIAL |

## Production, security and external blockers

- The deployed `/tools` route was observed redirecting to sign-in; no signed-in production journey was verified. Do not mark the directory, Data Lab or any product `PRODUCTION VERIFIED`.
- The latest repository-recorded service-access note (2026-11-15) did not establish an independent EYLO staging project or authorized test identities. Reconfirm exact project ownership and access before staging writes; do not use the unrelated project described in the historical note.
- Merging to `main` triggers the repository's production GitHub Pages deployment workflow. The active PRs are ready for review but were not merged in this execution. Obtain separate deployment approval before a merge that triggers production publication.
- Vercel reports `build-rate-limit` on #822, #825, #826 and #829. Do not buy an upgrade or bypass the limit. #824's Preview was successful at the last status check.
- No production database migration, production-data write, payment activation, secret exposure or paid service was performed.
- No comprehensive 77-product competitor matrix or fresh per-product accessibility/security/performance acceptance has been completed. Prior competitor work in this execution covered statistical methodology references only (SciPy 1.17 and jamovi); it is not a cross-product benchmark.

## Next executable tasks

1. Recheck exact-head status for #826 and the dependency stack before further PR-state changes; investigate any new failure at the failing step.
2. Keep the five feature PRs separate and verify each exact diff and current-main base again before a merge. Stop at production publication until separately authorized.
3. Run a focused route/security review of the highest-risk legacy authorization, storage and account-deletion candidates; create narrow replacements on current main rather than rebasing old integration bundles blindly.
4. Obtain an explicitly confirmed EYLO staging project and two authorized test accounts before hosted RLS, Storage, migration or account-switch acceptance.
5. Continue the 77-product audit from product 1, adding evidence per product (workflow, tests, route, security, accessibility, performance, staging and production) instead of carrying inherited evidence forward.
6. Build a current-source competitor matrix by category, then implement only verified, high-value gaps with focused acceptance criteria.

## Handover

- Current `main`: `5b77886ff119160395e15f262158dd6fd4e80d9e`.
- Current candidate statistics tree: `574c0dc37441e0573cf9ba5fdbda5edad1787c61`, exact PR #826 head `0de205759349b29a670fdb171a60a11eee5d7733`.
- This tracker is proposed in [PR #830](https://github.com/panagiotagrosdouli/eyloai/pull/830), based on current `main`; the documentation-only diff is one file.
- Active product branches: #822 → #824 → #825 → #826; #829 is independent on `main`.
- Working-tree test command already completed successfully on the exact #826 tree: `npm run check`; focused statistical suite: 17/17 passing.
- Documentation is the only change in this tracker branch. No tests were run for the documentation-only edit; run `git diff --check` before publishing.

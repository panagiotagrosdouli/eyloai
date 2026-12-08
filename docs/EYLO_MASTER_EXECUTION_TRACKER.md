## Current continuation — verified baseline and P0 PR triage (2026-12-08)

- **Current `main`:** `f77b7926bcfc92d7c0dc6a1bdfcb309d50cb7755` (latest fetched repository default branch). The Vercel production deployment is READY on this exact SHA (`dpl_BZZwHJg3jpJtxo7o4pDjwUEt6Nvy`, observed 2026-12-07); this is deployment provenance only, not authenticated production acceptance. No Preview deployment was found for this SHA.
- **Main CI:** Build #3307, EYLO Quality Gate #2420, Product quality #3234 and GitHub Pages deploy #478 all completed successfully on the exact SHA. Latest Vercel commit status reports deployment complete.
- **Branch governance:** GitHub repository rulesets were readable and returned an empty list. The branch-protection endpoint returned 403 from the GitHub integration, so current `main` branch protection could not be verified in this execution.
- **Local verification on exact `main`:** `npm ci` and `npm run check` passed (imports, both TypeScript projects, ESLint, all repository tests, production build and configured JavaScript chunk ceiling). `npm run db:review-plan` passed local plan validation: 46 selected migrations, 6 explicitly excluded, no plan issues, with four legacy history risks. No hosted migration was attempted.
- **Readiness:** `npm run release:readiness` and `npm run release:full-platform` both return NO-GO. The former lacks an authorized, source-matched staging identity/Preview and hosted auth, isolation, files, privacy, UX and operations acceptance. The full-platform validator keeps all 77 products blocked. The machine-readable product matrix has 77 `Partially implemented` records and refers to old inventory/audit SHAs (`f48e843…`, `efbb072…`); no product status advanced.
- **Current GitHub counts:** 53 open PRs (29 drafts) and 13 open Issues. Five prioritized PRs are classified in this execution; the other 48 PRs and ten other issues still need individual review. No PR was merged or closed.
- **P0 PR slice:** #894 (`6705975a`) and #893 (`72a08733`) remain clean, open drafts against current `main` (`f77b7926`). On the exact new #894 head, Build #3311, Quality Gate #2424 and disposable PostgreSQL preflight #298 passed; Product Quality #3238 was still in progress at last refresh. On exact #893, Build #3312 and Quality Gate #2425 passed; Product Quality #3239 was still in progress at last refresh. Vercel Preview deployment for both new heads is externally rate-limited (100 deployments/day); this is not a GitHub Actions failure. #892 (`ef43e6dc`) remains clean; Build #3308, Quality Gate #2421 and Product quality #3235 passed. Request cancellation prevents stale UI success; it cannot guarantee remote rollback after a late abort, and an owner-scoped reload reads the committed database state. The original #893 head `5bdb55c4` did have Actions: Build `47785805371`, Quality Gate `47785805237` and Product quality `47785805575` all passed on 2026-12-07, resolving the earlier empty-runs query discrepancy.
- **Current engineering changes:** #894 guards both onboarding profile writes with the initiating user ID, skips the secondary Auth-metadata update for those owner-bound writes, and maps missing-RPC responses to the existing safe schema-mismatch message. #893 canonicalizes JSON object keys and requires every embedded evidence snapshot to equal the transaction's returned saved-paper row; tests reject altered title/abstract and allow key-order differences. Both fixes were pushed to their existing draft PR branches. A further core-discovery fix captures the current owner before creating a project and passes that expected owner through every subsequent paper, researcher, and funding-record lookup/write; the shared literature saver now propagates the same owner check. Focused tests (15/15) and full `npm run check` passed locally on this branch. No hosted database or production data changed.
- **Older prioritized PRs:** #868 (`a7e8e71`) has no current Actions runs and is dirty against current `main`; its only functional change, the delayed resize and overflow diagnostics in `tests/e2e-company-landing.mjs`, is byte-for-byte present on current `main`. Classify **ALREADY IMPLEMENTED / RECOMMENDED FOR CLOSURE**; no closure was performed. #830 (`664a8be`) adds a 2026-12-05 tracker version, while the same tracker path is already on `main` with newer 2026-12-06 evidence. Classify **SUPERSEDED / RECOMMENDED FOR CLOSURE**; no closure was performed.
- **External blockers refreshed:** #573 still records an inactive Supabase project and denied Free-plan staging branch/project provisioning. #82 remains dependent on a separately confirmed staging project and two disposable identities. #309 still lacks source-matched hosted authentication/RLS/persistence acceptance. The other ten open issues were not individually audited in this execution. Do not probe or mutate the live database.

### Continued execution — discovery owner binding and GitHub audit (2026-12-08)

- **GitHub refresh:** Before opening this execution's PR #895, the repository had 53 open PRs and 13 open Issues. The 53 PR heads were individually refreshed for branch/base SHAs, changed-file manifests, and exact-head GitHub Actions; exact workflow results were fetched for all heads. The five priority PRs (#892/#893/#894/#868/#830) received substantive code review in the previous continuation; this continuation also reviewed and fixed the DiscoveryResults account-switch defect and opened #895. The remaining 48 PRs have only had their changed-file manifests and exact-head CI triaged here, not full source-line reviews. The open Issue list is 13; all 13 issue bodies and available comment histories were read. Do not report the PR audit as complete.
- **PR triage observations:** #785 (`@types/node` 26.6.11) has exact-head Product Quality failure; #783 (TypeScript 7.0.2) has Quality Gate and Product Quality failures; #782 (Vite 8.4.0) has Build, Quality Gate, Product Quality and disposable-schema preflight failures. These require fixes before review. #621 is stacked on the non-main `codex/research-workflow-navigation-20261126` branch and its exact-head Product Quality run failed; resolve/rebase its dependency before considering it. #893/#894/#895 GitHub Actions results are separately tracked above. All other old branches remain unclassified for source correctness until exact diffs and base relationships are fully reviewed. No PRs were closed or merged.
- **Issue audit (13/13 bodies and comment histories read):** #573 = externally blocked (inactive/failed staging history; Free-plan branch provisioning denied; no migration replay authorized); #82 = externally blocked (verified staging identity and two disposable accounts needed); #309 = externally blocked release gate (source-matched Preview plus hosted Auth/RLS/persistence acceptance still missing; 2026-11-27 checkpoint predates current main); #507 = externally blocked real OpenAI quota/billing/completion verification (source fix in draft #552 does not prove provider credits); #506 = upstream externally blocked (EURAXESS 403/502 path truthfully fails closed); #599 = dependent on #309 and commercial/legal readiness; #462 = superseded as a status source by current tracker but EYRA implementation work remains open; #295 = source spinner fix is implemented, email delivery and two-account sign-in recovery are externally unverified; #291 = export guardrails exist, account deletion and production privacy acceptance remain unverified; #159 = stale launch tracker superseded by #309/current tracker; #84 = owner/legal decisions for license and published terms/privacy; #83 = core browser journey remains open, local regressions do not establish hosted journey acceptance; #81 = human-judged discovery quality benchmark remains uncompleted. No Issue was closed.
- **Staging owner checklist:** (1) provision or identify an isolated non-production Supabase project and explicitly confirm its project ref is not production; (2) authorize the exact disposable project and two disposable user identities; (3) configure only its URL/publishable key and server-only test credentials in a matching Vercel Preview environment; (4) apply reviewed migrations to that isolated project only after separately approved schema/history reconciliation; (5) deploy a Preview built from the reviewed commit and record its immutable deployment ID; (6) run two-account RLS, auth, persistence, file, and browser acceptance; (7) retain sanitized evidence keyed to the exact source SHA. No staging project or credentials were created here.
- **Core workflow implementation:** Discovery project creation previously captured no owner across its multiple writes: a session switch after Project.create could route later SavedPaper/SavedResearcher/SavedOpportunity operations through the new account. `DiscoveryResults` now captures the initiating owner, passes it through the Project create and all follow-up reads/writes; the shared literature saver propagates the expected owner through filter/create/update. Regression tests assert owner propagation. Local focused tests passed 15/15; full `npm run check` passed; `db:review-plan` passed with 46 selected/6 excluded/4 history risks. `release:readiness` and `release:full-platform` remain NO-GO. This is client-side expected-owner protection plus existing database RLS; hosted two-account acceptance has not been run.
- **Remote review state:** Draft PR #895 is open and mergeable at latest head `a37255225445252011eb493991855afe2aa50bfc` (`fix/discovery-project-owner-binding-20261208` → `main`); source implementation commit `f5c39bab8e1bd23557cdb3728a45efa29035a2c5` passed Build #3313 and Quality Gate #2426, while Product Quality #3240 was cancelled when the tracker-only commit advanced the head. No Actions were returned for the docs-only latest head; the source itself has full local `npm run check` evidence. PR #894's exact new-head Build #3311, Quality Gate #2424, Product Quality #3238 and disposable PostgreSQL preflight #298 passed. PR #893's exact new-head Build #3312, Quality Gate #2425 and Product Quality #3239 passed. The Preview deploys for #893/#894 failed only due the free-tier 100/day deployment rate limit; neither hosted preview was validated.
- **Integration ordering:** Keep #894 blocked from frontend promotion until its owner-binding migration is reviewed/applied in an authorized isolated environment and the updated RPC schema is proven. #893 and #892 are independent review candidates after exact-head checks, with #892's cancellation semantics explicitly understood as client cancellation, not rollback. #895 is independent source-only work, but needs its exact-head Actions and two-account Preview test. Follow with #90 (project-scoped evidence) before its stacked child #93 only after each is rebased and their overlapping `DiscoveryResults` changes are reconciled with #895. Do not merge this queue automatically.

### Execution record — EYLO-BASELINE-2026-12-08

| Field | Record |
|---|---|
| Product/subsystem | Repository baseline, P0 PR triage, migration and release gates |
| Priority/status | P0 / LOCALLY VERIFIED; hosted acceptance BLOCKED |
| Problem/root cause | Historical tracker and product evidence predate current `main`; staging and two-account hosted proof is unavailable; recent owner-safety work is already in open PRs. |
| Implementation/files | Owner-bound onboarding profile writes and missing-RPC error mapping in #894; exact embedded evidence snapshot validation in #893; master tracker refreshed. No migration or production data changed. |
| Tests/results | Full `npm run check` passed on #894 and #893 worktrees (2,008 tests each); `npm run db:review-plan` passed on #894 (47 selected, 6 excluded, 4 history risks); main readiness gates remain NO-GO. |
| Commit/PR | #894 updated at `6705975aed4e0986d3c520ba32049f33cb86720a`; #893 updated at `72a08733bee388fed84f19c2bd118359405a8c2a`. New discovery owner-binding work is locally verified on `codex/execution-baseline-20261208`; remote review branch creation remains to be completed. |
| Dependencies/acceptance | #573 staging provisioning; #82 two-account auth/RLS tests; #309 source-matched Vercel Preview and hosted acceptance. No staging or production acceptance claimed. |
| Next action | Push the verified DiscoveryResults owner-binding fix for owner review, then continue the remaining open PR/Issue audit; 48 other PRs and 10 other Issues remain individually unaudited. |

## Current continuation — PR #862 revalidation (2026-12-06)

- Current `main` is `45d20df15b6b5fe23236b7dc622204a3f13d44e3`, including merged PR #864's correction to the OLS residual diagnostics. PR #862's latest branch head `538b88fccb84dd52a02e2108f35e4bcd26123b31` was missing part of the Data Lab page and the current OLS disclosure/test changes. The candidate restores the page, library and tests from current `main` and adds delayed old-owner read browser regressions for Flashcards and Study Planner.
- The candidate full `npm run check` passes: 1,968 Node tests, import checks, both TypeScript projects, ESLint, production build and configured chunk budget. `git diff --check` and browser test syntax validation pass. The first Product Quality attempt found an overly strict query matcher in the new Study Planner browser fixture; it is corrected to hold the authenticated owner's request. Exact-head Product Quality must pass on this final fix. Local Playwright execution remains blocked because Chromium is unavailable and its download endpoint returned HTTP 403.
- The 30 roadmap checkboxes remain manual. The 77-product inventory remains historical pending fresh per-product evidence; the independent full-platform validator remains NO-GO and hosted acceptance is not established. No production database or paid service was changed.

fc5edb992a2759adb30b46dda2a62c970e82b962
# EYLO Master Execution Tracker

## Current continuation — verified engineering state (2026-12-06)

- Verified current `main`: `2513655ec5c7de09baf504e3e407940eacf10bef`; PRs #862, #865, #866, #867, #870, #869, #871, #872 and #873 are merged. PR #862's exact-head checks passed. PR #866's Product Quality run `47634579214` passed strict public-company landing root-width assertions at 320px in day/night and public company routes. PR #871 retained that strict assertion and added two animation frames before measurement plus element-geometry diagnostics on failure; exact-head Build `47640834503`, Quality Gate `47640834481`, Product Quality `47640834553`, and post-merge Build `47642361874`, Quality Gate `47642361964`, Product Quality `47642361808` and Pages `47642361933` all passed. The recurring overflow was not reproduced; no CSS root-cause fix is claimed.
- PR #865's exact-head Build, Quality Gate, Product Quality and Pages checks passed. PR #870's exact-head Build `47638226193`, Quality Gate `47638225970`, Product Quality `47638226217` and post-merge Build `47638891563`, Quality Gate `47638891574`, Product Quality `47638891482`, Pages `47638891477` passed. PR #869 exact-head Build `47639014288`, Quality Gate `47639014213`, Product Quality `47639014214` and post-merge Build `47639898486`, Quality Gate `47639898436`, Product Quality `47639898439`, Pages `47639898433` passed.
- PR #867 refreshed product 45's onboarding map. The structural crosswalk references 215 source files, 122 route sources and 271 test files across 77 product records, with zero missing mapped paths. This is path-existence evidence only. All 77 statuses remain PARTIAL.
- PR #870 added OLS variance inflation factors from the inverse centered predictor correlation matrix, visible in the Research Data Lab UI and CSV export, with no universal cutoff. Full local check passed with 1,972 tests. PR #869 added privacy-preserving EYRA memory-use receipts; full local check passed with 1,973 tests on the candidate. PR #872 then rejected sparse, duplicate, coerced-ID and malformed-expiry memory results, preserving non-echo of private content; exact-head Build `47643381850`, Quality Gate `47643381839`, Product Quality `47643381837` and post-merge Build `47644248582`, Quality Gate `47644248596`, Product Quality `47644248568`, Pages `47644248607` all passed.
- PR #873 exact-head Build `47644884231`, Quality Gate `47644884209` and Product Quality `47644884202` passed. Its post-merge Build `47647681631`, Quality Gate `47647681690` and Pages `47647681594` passed; post-merge Product Quality `47647681623` was canceled, so this documentation merge is not hosted acceptance.
- Competitive increments cover two bounded product slices: EYLO Memory and Research Data Lab regression. All other product capability reviews remain open. The 30 roadmap items remain manually controlled and unchanged. Production readiness remains NO-GO; no production DB was modified and no additional charges were incurred.

Last updated: 2026-12-06 (Europe/Athens)
Repository: panagiotagrosdouli/eyloai
Verified main at checkpoint: `2299cad7910cac70168ea794695d5de0fe59a3aa`

## Active continuation — master roadmap page and evidence model (2026-12-06)

- Latest fetched `origin/main`: `d585d51ecf8ba9fa0a8712e603c9bdbd68268ea0`, which includes merged #858, #859 and #860. #859 adds Dunn/Holm follow-up, so do not duplicate that numerical implementation.
- Private roadmap PR [#860](https://github.com/panagiotagrosdouli/eyloai/pull/860) merged as `d585d51ecf8ba9fa0a8712e603c9bdbd68268ea0` after exact-head Build `47627557881`, EYLO Quality Gate `47627557893` and Product Quality `47627557854` passed on head `398f6c6f7c8178d73df87ab9e84db272f6b709dc`. Post-merge Build `47628412408`, Quality Gate `47628412464`, Product Quality `47628412357` and GitHub Pages deploy `47628412380` all passed. Vercel production deployment `dpl_7Ut1AKQA4ci63jkCaLjyU379TZ2g` is READY at the exact `d585d51` commit. The Preview was Ignored; production deployment readiness does not establish signed-in page acceptance or full-platform acceptance. The authenticated `/roadmap` provides the six sections and 30 manually controlled criteria, account-keyed current-browser persistence, and cleanup during confirmed account deletion. Checklist default is 0/30; checked items never determine engineering readiness.
- Persistent engineering inventory is `docs/integration/product-matrix.json` (77 products) plus the product-level narratives below. Its inventory/audit commits are historical (`f48e8430d49085384aa1b8a25565806329134090` / `efbb07251ffced13ff3fabf6d1ee83eabad3129a`), so treat it as inherited evidence and refresh each affected product before asserting current status.
- Per-product evidence fields include product ID/name, implementation status and verified scope (`status`, `tracker_statement`), open PR references, source routes, backend APIs, Supabase entities and migrations, automated-test files/status/source commit, integration coverage, staging and production acceptance, deployment dependencies and blockers. PR state must be refreshed from GitHub; stale references do not imply an open or merged PR.
- Status is evidence-gated: NOT STARTED → IN DEVELOPMENT → IMPLEMENTED → LOCALLY VERIFIED → CI VERIFIED → MERGED → STAGING VERIFIED → PRODUCTION VERIFIED; BLOCKED records a specific external or technical blocker. A manual checkbox, route or source-file presence is never evidence for advancing this status.
- The read-only full-platform validator on base main `e8d665677495bf423b23e95c15d61d89e4149384` returned `NO-GO`, `production_authorized: false`, and 77/77 products `BLOCKED`; it cites missing route/backend inventory, exact-SHA hosted reports, staging identity and underlying security/operations gates. This merge does not establish all 77 products or hosted acceptance.
- Candidate `npm run check` passes on the roadmap worktree: 1,961 Node tests, import checks, both TypeScript projects, ESLint, production build and configured chunk budget. The status dashboard labels its `product-matrix.json` source as historical (inventory commit `f48e843…`) and marks stored PR state unverified. Local checks do not refresh that 77-product inventory or prove staging/production acceptance.
- No upgrade, production database mutation or authenticated hosted acceptance was initiated by #860.

### Next executable tasks

1. Use #860's READY Vercel deployment for signed-in `/roadmap` acceptance when authorized test identities are available; exact-SHA two-user hosted acceptance is not established.
2. Verify all required exact-head runs on PR #864; merge only after each passes, then inspect post-merge runs.
3. Audit the 77-product inventory in bounded slices, refresh evidence against exact main SHAs, and continue safe local/disposable tests. Hosted acceptance remains blocked pending an owner-verified nonproduction Supabase identity and two disposable accounts.

## Active continuation — Research Data Lab regression (2026-12-06)

- The OLS implementation from [PR #861](https://github.com/panagiotagrosdouli/eyloai/pull/861) merged into main as `37a7d4a003009a790a6fb6328fec0b5e7b8194e5`; its PR checks and post-merge Build, Quality Gate, Product Quality and GitHub Pages deploy passed. A scientific review found the fitted-residual D’Agostino–Pearson iid p-value was not calibrated for dependent, leverage-affected OLS residuals and that the inference disclosures needed to state the constant-variance assumption.
- Follow-up PR [#864](https://github.com/panagiotagrosdouli/eyloai/pull/864) removes that p-value, labels unadjusted moment skewness/excess kurtosis descriptive-only, and states the assumptions for conventional OLS standard errors and finite-sample t/F inference. Five focused tests and the full local check passed on the code candidate: 1,966 tests, imports, both TS projects, ESLint, production build and chunk budget. Exact-head Build passed before this tracker-only refresh; final hosted checks must match the latest head. Hosted researcher acceptance remains unverified. The full-platform validator remains `NO-GO`, `production_authorized: false`, and 77/77 products `BLOCKED`.
- #860's exact-head Build, Quality Gate and Product Quality all passed and it merged as `d585d51ecf8ba9fa0a8712e603c9bdbd68268ea0`. Post-merge Build, Quality Gate, Product Quality and GitHub Pages deploy all passed; Vercel production deployment `dpl_7Ut1AKQA4ci63jkCaLjyU379TZ2g` is READY on that source SHA. The ignored Preview means authenticated two-user `/roadmap` acceptance is still unverified.
- The 30 checklist items remain manually controlled, unchecked by default, and separate from engineering evidence. The full-platform validator's last verified result is `NO-GO`, `production_authorized: false`, all 77 products blocked; no product checkboxes or evidence stages were advanced by this local regression work.

### Next actions

1. Use #860's READY Vercel deployment for signed-in `/roadmap` acceptance when authorized test identities are available; exact-SHA two-user hosted acceptance is not established.
2. Verify PR #864's exact-head checks and merge only after all required checks pass; inspect post-merge runs and deployment state afterward.
3. Continue bounded 77-product, EYRA, UI/UX, security and production-readiness work while preserving the release `NO-GO` until evidence clears its gates.

## Active handover — resume here first

### Current continuation — 2026-12-06

- Main is now `6822d42a4060b62ca9b85011233866f693df0610`. #858's account-bound personal-tools fix merged through a separate repository process. Its Build `47579139726`, Quality Gate `47579139764`, and GitHub Pages deploy `47579139743` passed. Product Quality run `47579139712` initially failed at the public company landing responsive check (`no root overflow at 320`). Rerun job `145906799940` passed the same landing step and the full Product Quality suite; classify the first failure as intermittent, with no confirmed layout defect.
- Dunn candidate [#859](https://github.com/panagiotagrosdouli/eyloai/pull/859) was preserved at `backup/dunn-before-858-rebase-20261205`, then rebuilt on latest main `6822d42a4060b62ca9b85011233866f693df0610`. Current head `f5a0ff3f6df50fc7289106469a229bd57009d839` passed exact-head Build `47580449791`, Quality Gate `47580449736`, and Product Quality `47580449737`. Product Quality passed on #859; the 320 px overflow seen on #858's main run is not reproduced on this candidate and remains under separate investigation.
- Vercel reports `build-rate-limit` for current main and the Dunn candidate; no deployment exists for these SHAs. The `eyloai.vercel.app` alias still resolves to Ready production deployment `f826f0a18abd41b5ad3beef2f86fcde646b7071a`. No upgrade, project setting change, or deployment was made.
- The full-platform validator returns `NO-GO`, `production_authorized: false`, and `BLOCKED` for all 77 products. An owner-verified nonproduction Supabase project, two disposable identities, route/backend inventories and exact-preview hosted acceptance are missing. No production database write was performed.

### Latest verified checkpoint (supersedes earlier status statements)

- PR #840's master handover is now in main as `fd6fdceb2b9aa7fd4d4923d0d9337d8bb9aaeb0a`; that docs-only merge is based on #849 (`013d8fa188baa5d0404196e73c4b7b5a5fa93ed3`). The separate GitHub process merged #840; no merge action was taken here.
- Main now includes #851's bounded exact Mann–Whitney U, #852's Wilcoxon signed-rank numerical core, and merged #853's tie-corrected Kruskal–Wallis. PR #853 merged as `27944d9ae3cc3897a09bd5070d56f2a21bb94ad7` through a separate repository process. #850 was superseded and closed; its prior head is preserved at `backup/data-lab-pre-851-rebase-20261205`.
- Main now includes #848 Greeklish continuation guidance and #849 volatile EYRA cache clearing, plus all earlier #845–#847 work. On current main `fd6fdceb2b9aa7fd4d4923d0d9337d8bb9aaeb0a`, Build `47572346334`, EYLO Quality Gate `47572346371`, Product Quality `47572346359` and GitHub Pages deploy `47572346353` all passed. Vercel preview reports `api-deployments-free-per-day` (more than 100 deployments); no upgrade was purchased.
- Merged #853 changed eight intended files. On exact PR head `e9fb2b594d71083f12d705abf966c1a6fad0246b`, Build `47574631326`, EYLO Quality Gate `47574631298`, disposable PostgreSQL/full local Supabase acceptance `47574631366`, and Product Quality `47574631309` passed. Full local `npm run check` passed on the same source tree: 1,945 Node tests, imports, both TypeScript projects, ESLint, production build and chunk budget.
- The full-platform readiness validator on the same candidate code tree returns `NO-GO`, `production_authorized: false`, and all 77 products `BLOCKED`. An owner-verified nonproduction Supabase project, two disposable user identities, exact-preview evidence, and hosted product acceptance remain missing. This is a release gate, not evidence that local implementation stopped.
- Main Build `47575499374`, EYLO Quality Gate `47575499406`, Product Quality `47575499394`, and GitHub Pages deploy `47575499309` passed on `27944d9`. The Pages deploy followed the separate #853 merge process; this execution did not initiate a merge or deployment.
- Vercel reports `api-deployments-free-per-day` (more than 100 deployments); no upgrade was purchased. No preview was produced for #853. No production database mutation was performed.
- #845 merged successfully at `8dd093ba5ccaf08e0352dad51c043bf1e86b7fae` after exact-head Build, Quality Gate and Product Quality passed.
- #846 merged successfully at `35785bc74a7914258e4d62213ae4d05bdaba9d84` after all three exact-head CI workflows passed; adds Welch one-way ANOVA. Local full-check report: 1,923 tests. No overlapping files with #845.
- #847 merged successfully at `81590f2e5fb31840ad33c4cff56f9b3ec6cbe41b` after exact-head Build, Quality Gate and Product Quality passed. The separate GitHub process initiated the merge while this execution was checking CI; I did not call a merge action.
- On merged main `81590f2e5fb31840ad33c4cff56f9b3ec6cbe41b`, Build, Quality Gate, Product Quality run `47570173691` and GitHub Pages deployment passed. Vercel reports the free daily `build-rate-limit`. No upgrade or database change was made. Authenticated post-deployment acceptance is still unverified.
- #848 Greeklish continuation guidance is ready for review, not merged. After the merge-base review showed no file conflicts, its branch was preserved at a backup ref and integrated with current main `81590f2e5fb31840ad33c4cff56f9b3ec6cbe41b`; the diff remains two intended files. Local full `npm run check` and updated-head Build, Quality Gate, disposable PostgreSQL preflight and Product Quality run `47570455620` passed. Vercel Preview is at the free daily limit.
- User explicitly authorized GitHub merges; production database mutations and paid upgrades remain separately gated. Hosted authenticated acceptance is not established by a merge alone.
- Next: continue source-backed audit and implementation across all 77 products, EYRA AI, Research Data Lab, security, Supabase/RLS, accessibility and responsive UX. The readiness validator remains `NO-GO` for all 77 until fresh exact-SHA hosted acceptance evidence and an owner-verified nonproduction Supabase project with two disposable test identities are available. No production DB or deployment authorization is implied by these merges.


This checkpoint supersedes the earlier snapshot reproduced below. Historical PR statuses are not current. Always fetch current main and inspect exact-head CI before merging. Work is authorized in GitHub; production DB changes and paid upgrades remain separately gated. Main merges may trigger production publishing; verify post-merge deployment rather than claiming success from the merge alone.

- #822 merged one-sample and paired t-tests.
- Current main contains independent Student/Welch tests (verified by source exports and blob comparison against canonical #824).
- [#837](https://github.com/panagiotagrosdouli/eyloai/pull/837) merged CSV parser allocation hardening at `dc15d9ed159c221fb0e5b9aa86433dabece0fe42`. Exact-head Build, EYLO Quality Gate and Product Quality passed. Its Preview hit the free daily limit; this did not prevent the later main Vercel check from succeeding.
- [#845](https://github.com/panagiotagrosdouli/eyloai/pull/845) carries the notification-link safety fix and tracker evidence, rebased on current main including #839 and #844. New head `d32873c670694c3b3124a40ceff03a0cf30ba9db`; exact local `TMPDIR=.tmp npm run check` passed with 1,920 tests. Exact-head Build, Quality Gate and Product Quality run `47567121871` passed; browser checks covered authenticated EYRA, Library, timer/quiz/learning and 22 product workflows. Vercel failed on the free daily deployment limit. #836/#838 are closed as superseded.
- [#839](https://github.com/panagiotagrosdouli/eyloai/pull/839) merged as `15fcf38b117884fec0bda0b0caa4d84b59ae4261`, integrating Spearman, ANOVA and Kendall on hardened current main. Exact PR head `5430c6bade66719744521a949562638991f752a0`; eight changed files and no CSV-parser regression. Local full `npm run check` passed with 1,916 tests. Pre-merge Build, Quality Gate, Product Quality and disposable PostgreSQL preflight passed. The main Build, Quality Gate, GitHub Pages deploy, Vercel status and Product Quality all passed. The Product Quality run completed browser authentication, EYRA streaming, Library, timer/quiz/learning, 22 product workflows, public landing, discovery error attribution, source resilience, secure credentials and deterministic relevance checks. A separate GitHub process merged #839 while this task was updating PR metadata; I did not call a merge action. No DB migration ran and authenticated production acceptance remains unverified.
- Superseded #833/#834 and the narrower duplicate #841/#843 are closed. Their statistical changes are carried by merged #839; the original #825/#826/#831 PRs are closed. #824 is already in current main via merged #832.
- Tools personalization #829 was closed without merge. [#844](https://github.com/panagiotagrosdouli/eyloai/pull/844) added owner-keyed favorites/recents and deletion cleanup; it merged as `ac4a80b768c780795a1d6323c2d00a5b2b86f1eb` through a separate GitHub process, not by an action in this task. Exact-head local tests (1,920) and Build, Quality Gate and Product Quality passed, including authenticated browser coverage. On main, Build, Quality Gate, Product Quality and GitHub Pages deploy passed; Vercel hit the free daily limit. No DB migration ran and no authenticated production acceptance was performed. #842 is closed as a duplicate.
- #830 earlier tracker conflicts with current main metadata; this handover preserves its historical inventory, not its obsolete current-status claims.
- The local full-platform readiness validator on exact main `ac4a80b768c780795a1d6323c2d00a5b2b86f1eb` returned `NO-GO`, `production_authorized: false`, and `BLOCKED` for all 77 products. It also blocks the site, all five cross-product workflows and additional inventory because exact-SHA hosted evidence, two disposable test identities, an independently verified nonproduction Supabase staging identity, and explicit route/backend/data inventories are missing. No production schema or data was changed.

## Competitive audit — first product slice: Research Data Lab

Snapshot taken 2026-12-05 from official product documentation; this begins the audit and does not represent a 77-product comparison.

| Product | Verified competitor capabilities | Current EYLO gap and product implication |
| --- | --- | --- |
| jamovi | Built-in one-sample, independent and paired t-tests; one-way ANOVA supports Welch and classical variants, diagnostics and post-hoc options; nonparametric one-way analysis supports Kruskal–Wallis and pairwise comparisons. Analyses and results can be saved together. [Features](https://www.jamovi.org/features.html) · [Kruskal–Wallis reference](https://docs.jamovi.org/jmv/jmv_anovaNP.html) · [One-way ANOVA reference](https://docs.jamovi.org/jmv/jmv_anovaOneW.html) | Main has browser-local classical/Welch ANOVA and bounded exact Mann–Whitney U (#851). Draft [#853](https://github.com/panagiotagrosdouli/eyloai/pull/853) adds tie-corrected Kruskal–Wallis with a five-per-group approximation guard. Pairwise follow-up tests, diagnostics and assumption tests remain absent. Validate multiplicity handling and small-cell disclosure before adding post-hoc methods. |
| JASP | Offers frequentist and Bayesian analyses. Its current student guide documents Kruskal–Wallis and Dunn post-hoc comparisons; analyses and interpretations are stored with the data in a JASP file. [Features](https://jasp-stats.org/features/) · [2025 Kruskal–Wallis guide](https://jasp-stats.org/wp-content/uploads/2025/07/Statistical-Analysis-in-JASP-A-guide-for-students-2025.pdf#page=104) · [Overview](https://jasp-stats.org/) | Bayesian analyses, Dunn comparisons and connected reproducible reports are not in the current EYLO Data Lab scope. Evaluate demand and scientific review requirements before adding them. |

This comparison is feature-level only; no hands-on usability, pricing, privacy-policy or performance test was performed. Continue the same source-backed comparison for each of the 77 registered products and record which gaps are verified, prioritized, implemented and accepted.

## Next executable tasks

1. #845 exact-head Build, Quality Gate and Product Quality passed. Keep it unmerged until the existing production-publication approval requirement is satisfied; its Preview hit the free daily deployment limit, and no upgrade was purchased.
2. #839 and #844 are merged; their GitHub Pages deployments passed, but authenticated production acceptance was not performed. Keep #845 unmerged until the existing production-publication approval requirement is satisfied; no production DB migration or write is authorized by this handover.
3. Continue the 77-product audit from product 1, including EYRA AI, Research Data Lab, security, Supabase/RLS, accessibility, responsive UX and production-readiness evidence. The readiness validator currently returns 77/77 BLOCKED; the inventory below remains inherited PARTIAL status until exact-SHA acceptance evidence exists.
4. #846 exact-head Build, Quality Gate and Product Quality passed; local `npm run check` passed with 1,923 tests. Keep it unmerged until deployment authorization is satisfied.
5. Continue the current-source competitor matrix by category and implement only verified high-value gaps with focused scientific and security acceptance.
5. Maintain this file with commit links, exact CI outcomes and blockers. Do not claim background execution, local tests or production acceptance without evidence.

## Historical checkpoint (preserved from #830; superseded by active handover)

# EYLO Master Execution Tracker

Last updated: **2026-12-05 (Europe/Athens)**
Repository: `panagiotagrosdouli/eyloai`
Current remote `main`: `6510c7394f0fdd202d45a8d072bfbe9db313100d`
Status vocabulary: `PARTIAL` means implementation exists but complete product acceptance is not established. `NOT RUN` is not a pass. No product below is represented as production-ready.

## Resume here

This is the current cross-session handover. The older [PRODUCT_IMPLEMENTATION_TRACKER.md](PRODUCT_IMPLEMENTATION_TRACKER.md) is the original detailed 77-product audit (dated 2026-11-14); [FULL_PLATFORM_IMPLEMENTATION_TRACKER.md](FULL_PLATFORM_IMPLEMENTATION_TRACKER.md) contains the incremental product evidence. Their historical results are not fresh acceptance. The machine-readable [product matrix](integration/product-matrix.json) records an earlier audited main commit (`efbb072…`), so it is inventory and inherited evidence, not proof that every route or product was re-audited on current main.

PR #822 was merged into main at `6510c7394f0fdd202d45a8d072bfbe9db313100d` during this execution. The remaining Research Data Lab stack is #824 → #825 → #826 → #831; #829 is independent on main; Build, EYLO Quality Gate and authenticated Product Quality passed on exact head. #830 is this tracker PR. Exact-head status and boundaries are below.

## Current execution increment

### Research Data Lab

The candidate adds independent Student/Welch tests (Welch default), descriptive Spearman and Kendall tau-b, and classical one-way ANOVA with effect sizes on top of the one-sample and paired Student tests now merged in #822. Calculations are browser-local. The UI discloses assumptions and interpretive limits; aggregate exports omit source rows and apply formula protection and minimum-cell suppression. SciPy 1.17 references cover the t-tests, ANOVA and tie-corrected Kendall tau-b. Spearman and Kendall are descriptive and report no inferential p-values. ANOVA has no post-hoc comparisons or assumption tests.

**Local evidence:** `npm run check` passed on the exact Kendall candidate tree `84a9defc935c076f7f5f552f03287658e6b08cc0`, matching remote #831 head `9f13fecc2717d70750d0251cde343690f49d8713`. It runs import checks, both TypeScript projects, ESLint, all Node tests, production build and the configured chunk budget. The focused correlation, Spearman/Kendall and UI suite passed 34/34 tests. This is local evidence, not staging or production acceptance.

### Tools directory

PR #829 adds account-keyed, current-device favorites and recent tools (capped at eight), category-based recommendations with an explanation, stale-slug filtering, deletion cleanup, and a route-integrity regression test for every directory link. Exact-head Build, EYLO Quality Gate and Product Quality passed, including authenticated browser coverage. Local Playwright was unavailable because Chromium is absent; the reconstructed duplicate recorded a browser CDN HTTP 403 while attempting installation. Local Playwright could not run because Chromium is absent in this workspace.

## Current PR and deployment state

The exact PR #822 checks (Build, EYLO Quality Gate, Product Quality and schema preflight) passed before merge. The merge produced main commit `6510c7394f0fdd202d45a8d072bfbe9db313100d`; its Build, Quality Gate and public GitHub Pages deployment passed, and Vercel reports success. Main's Product Quality browser workflow has now passed. PR #822 was merged externally, not by this execution.

| Order | PR / exact head | Base | Current exact-head checks | Preview / boundary |
| --- | --- | --- | --- | --- |
| Merged | [#822](https://github.com/panagiotagrosdouli/eyloai/pull/822) `37417a561defc29cf583efafac92363adb25eff9` | `main` `5b77886` | Merged. Pre-merge Build, Quality Gate, Product Quality and schema preflight passed. Main deploy workflow passed. | Vercel on main successful. Signed-in production researcher acceptance remains unverified. |
| 1 | [#824](https://github.com/panagiotagrosdouli/eyloai/pull/824) `400fc54627b61e7a58bcc19d6bf020d13caa14e0` | `main` `6510c73` | Build, EYLO Quality Gate and Product Quality passed. Exact diff: six files. | Vercel Preview blocked by free daily deployment limit. |
| 2 | [#825](https://github.com/panagiotagrosdouli/eyloai/pull/825) `5ac416046fdef92146f16f413241c5ced1b71fd4` | #824 `400fc54` | Product Quality passed. Exact diff: three Spearman files. | Vercel Preview blocked by free daily deployment limit. |
| 3 | [#826](https://github.com/panagiotagrosdouli/eyloai/pull/826) `23b8c8ebd9b30b31ccbdda6f79714c0010d8d7e4` | #825 `5ac4160` | Product Quality and disposable PostgreSQL schema preflight passed. Exact diff: five ANOVA files. | Vercel Preview blocked by free daily deployment limit. |
| 4 | [#831](https://github.com/panagiotagrosdouli/eyloai/pull/831) `9f13fecc2717d70750d0251cde343690f49d8713` | #826 `23b8c8e` | Product Quality passed; ready for review. Exact diff: five Kendall tau-b files. | Vercel Preview blocked by free daily deployment limit. |
| Independent | [#829](https://github.com/panagiotagrosdouli/eyloai/pull/829) `bd97a3e0176a95454ec096e91baff223fb7764ad` | `main` `6510c73` | Ready; Build, EYLO Quality Gate and authenticated Product Quality passed. Exact diff: nine files. | Vercel Preview blocked by free daily deployment limit. |

Merged prerequisites on current main: #821 (expanded descriptive statistics), #828 (owner-isolated, paginated project chooser), and #822 (one-sample and paired Student tests). The active code PRs remain unmerged. PR #829's exact-head hosted checks passed. The persistent tracker is proposed in documentation-only [PR #830](https://github.com/panagiotagrosdouli/eyloai/pull/830).

## Open PR recovery

Latest GitHub inventory: **46 open PRs**, **20 ready**, **26 draft**, **38 not mergeable**. Changed-file scopes were retrieved for the full list; this is metadata/scope triage, not a full line-by-line code/security review of every legacy patch.

High-risk stale candidates need isolated rebase and code review before any integration:

| PR | Current state relative to `main` | Next action |
| --- | --- | --- |
| #814 | Draft, conflicts; 57 main commits behind; 26 changed files; no pull-request run on exact head. | Keep draft; rebase/review design assets, landing/auth/layout changes and final browser evidence. |
| #660 | Not mergeable; 515 main commits behind; 108 files. | Do not merge as a bundle. Inventory feature value and split/rebase only still-needed changes. |
| #627 | Not mergeable; 665 commits behind; 39 files in the original PR scope. | Preserve scientific evaluation/grant work for review; do not use the stale branch as an integration base. |
| #619 | Not mergeable; 829 commits behind; one changed data file. | Verify provenance and whether this feed data is still needed before replacing or closing. |
| #597 | Not mergeable; 830 commits behind; 13 files; historical checks passed only on its old head. | Revalidate storage acceptance scripts and release probes against current safety policy before reuse. |
| #621, #93 | GitHub says mergeable, but each targets another non-main branch. | Review their full dependency chain separately; not part of the current ready stack. |
| Legacy release/security clusters (#197–#210 and others) | Many overlaps across `package.json`, app/layout, APIs, auth, discovery and tests; most are not mergeable. | Do not bulk-merge. Group by still-needed outcome, inspect current main for already-integrated behavior, then prepare narrow replacements. |

The 46-PR file inventory exposed substantial overlap; mergeability alone is not evidence that a patch is still needed or safe. PR #832 was closed after review: it duplicated #824's six-file independent-test scope, deleted 1,469 lines from `tests/e2e-auth.mjs`, and failed the Quality Gate and Product Quality. PR #833 was closed as a duplicate of #825; its Product Quality failed on the reconstructed branch, which also removed 1,469 lines from `tests/e2e-auth.mjs`. PR #834 was closed as a duplicate of #826 and depended on #833. PR #835 was closed after all eight implementation/test file patches were confirmed byte-for-byte identical to #829; its additional local verification checkpoint is captured here. The original branches are preserved; #824/#825/#826/#829 remain canonical.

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

- PR #822's merge deployed commit `6510c7394f0fdd202d45a8d072bfbe9db313100d` to GitHub Pages successfully; the Vercel status on main is successful. This confirms deployment completion, not authenticated product acceptance. The deployed `/tools` route was observed redirecting to sign-in; no signed-in production journey was verified. Do not mark the directory, Data Lab or any product `PRODUCTION VERIFIED`.
- The latest repository-recorded service-access note (2026-11-15) did not establish an independent EYLO staging project or authorized test identities. Reconfirm exact project ownership and access before staging writes; do not use the unrelated project described in the historical note.
- Merging to `main` triggers the repository's production GitHub Pages deployment workflow. The active PRs are ready for review but were not merged in this execution. Obtain separate deployment approval before a merge that triggers production publication.
- Vercel reports `build-rate-limit` on #822, #825, #826 and #829. Do not buy an upgrade or bypass the limit. #824's Preview was successful at the last status check.
- No production database migration, production-data write, payment activation, secret exposure or paid service was performed.
- No comprehensive 77-product competitor matrix or fresh per-product accessibility/security/performance acceptance has been completed. Prior competitor work in this execution covered statistical methodology references only (SciPy 1.17 and jamovi); it is not a cross-product benchmark.

## Next executable tasks

1. Re-run the full-platform readiness validator on each exact source SHA and keep the release gate closed until its staging and preview evidence requirements pass.
2. Continue the 77-product audit from product 1, recording implementation, route, workflow, security, accessibility, performance, tests, staging and production evidence separately.
3. Run the current-source competitor analysis by category and implement verified high-value gaps with focused acceptance criteria.
4. Continue P0 route/security work across authorization, storage, Supabase/RLS, and account deletion; use disposable nonproduction identities for hosted acceptance.
5. Obtain explicit owner confirmation of the nonproduction Supabase project and two authorized test accounts before hosted RLS, storage, migration, or account-switch acceptance.

## Handover

- Current `main`: `27944d9ae3cc3897a09bd5070d56f2a21bb94ad7`; it includes #851, #852 and merged #853.
- #853's exact head `e9fb2b594d71083f12d705abf966c1a6fad0246b` changed eight files. Local full `npm run check` passed with 1,945 Node tests; Build, Quality Gate, disposable PostgreSQL/full local Supabase acceptance and Product Quality passed on that exact head. Main Pages deploy and main Product Quality passed.
- Data Lab dependency chain #822 → #824 → #825 → #826 was reconstructed and merged through #839; independent #829 personalization was reconstructed and merged through #844. No regression or replacement of those improvements is proposed by #853.
- The 77-product mission remains in progress. Readiness remains NO-GO because a confirmed nonproduction project and two disposable test identities plus fresh hosted product acceptance remain outstanding. No production database write or paid Vercel upgrade was made.
## Current continuation — 320px acceptance, PR #862 and logistic regression (2026-12-06)

- Current `main` is `2299cad7910cac70168ea794695d5de0fe59a3aa`. Its landing E2E now waits for responsive layout after resize and emits offending-element diagnostics while preserving the strict `document.documentElement.scrollWidth <= innerWidth + 1` assertion. Product Quality was cancelled before the landing step ran on that main run; mobile root acceptance is not yet verified. Local Playwright is blocked because Chromium is absent and its CDN download returned HTTP 403.
- PR #862 targets current main. Revalidation found an earlier merge had removed the merged Data Lab regression UI, implementation and tests. The corrected PR tree restores all three and its diff now contains only learning-workspace changes plus execution notes. Build and Quality Gate passed; Product Quality was cancelled before the browser step and its cancelled job is being rerun. Do not merge until the rerun passes on the exact head.
- A separate logistic-regression candidate is under development on `codex/data-lab-logistic-20261206`. It adds binary 0/1 maximum-likelihood logistic regression, odds ratios and Wald intervals, asymptotic likelihood-ratio inference, separation/convergence and event-count screens, explicit untested-assumption disclosures, and an aggregate JSON reproducibility report. The synthetic two-group estimates and covariance match their closed-form maximum-likelihood values. Focused tests pass; the full local check passed on the candidate. Exact-head CI is pending.
- Competitive-source review has begun for memory and researcher workflows. Primary competitor documentation shows researcher-controlled memory controls and source visibility, as well as Zotero's non-duplicating multi-collection/tag model. These sources motivate further EYRA source receipts and linked research-catalog work, not claims that those features are already implemented: [memory controls and sources](https://help.openai.com/en/articles/8590148-memory-faq), [Zotero notes](https://www.zotero.org/support/notes), [Zotero collections and tags](https://www.zotero.org/support/collections_and_tags/). The full 77-product audit remains in progress.
- Roadmap checkboxes remain manual and unchanged. The full-platform validator remains NO-GO; hosted acceptance is not established. No production database or paid service was changed.


## Research Data Lab — multicollinearity diagnostic (2026-12-06)

- Verified statsmodels' official VIF definition and inverse-correlation-matrix calculation; implemented per-predictor VIF in EYLO OLS diagnostics, UI and reproducible CSV. An analytical correlated-predictor fixture and orthogonal-predictor fixture verify VIF=2 and VIF=1 respectively. This is a descriptive diagnostic with no universal cutoff; it does not mark the Research Data Lab manual roadmap criterion complete. See `docs/integration/competitor-audit-2026-12-06-linear-regression.md`.

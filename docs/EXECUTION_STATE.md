# EYLO Execution State

- Updated: 2026-12-01 (Europe/Athens)
- Working branch: `codex/eylo-execution-baseline`
- Base: `main`
- Current phase: Wave 1 baseline, partial; one verified CI security hardening completed.
- Overall transformation status: In progress. No completion or production-readiness claim.

## Completed this session

- Confirmed repository metadata and default branch through GitHub.
- Created working branch `codex/eylo-execution-baseline`.
- Read README, package scripts, discovery evaluation protocol, discovery and EYRA API routes, rate-limit and provider-coordination modules, CORS, response-size boundary, and Supabase server configuration.
- Added the execution plan, scorecard, technical and security audit, AI evaluation, scientific validation, architecture decisions, production readiness, limitations, and this continuation state.
- Read prior repository audit and commercial-readiness records; reconciled this baseline with their date-scoped hosted blockers.
- Disabled persisted checkout credentials in the two read-only EYRA preflight jobs and public production smoke workflow; added regression coverage.
- Ran `npm ci`, focused workflow security tests (2/2), `npm run check` (imports, both TypeScript projects, lint, 1,454 tests, build and bundle budget passed), and `npm run benchmark:relevance` (5/5 plus DOI suffix regression passed).
- Ran `npm run release:readiness`; result is NO-GO because hosted staging, two-user isolation, recovery, and human scientific review evidence are absent.
- GitHub Actions on code SHA `99b2611`: Build, Product Quality, EYLO Quality Gate, and EYRA schema preflight all succeeded. The Vercel Preview check failed with a build-rate-limit / upgrade-to-Pro message; this did not affect GitHub build or tests.

## Files changed

- `docs/MASTER_EXECUTION_PLAN.md`
- `docs/PRODUCT_EXCELLENCE_SCORECARD.md`
- `docs/TECHNICAL_AUDIT.md`
- `docs/SECURITY_AUDIT.md`
- `docs/AI_EVALUATION.md`
- `docs/SCIENTIFIC_VALIDATION.md`
- `docs/ARCHITECTURE_DECISIONS.md`
- `docs/PRODUCTION_READINESS.md`
- `docs/KNOWN_LIMITATIONS.md`
- `docs/EXECUTION_STATE.md`
- `.github/workflows/eyra-schema-preflight.yml`
- `.github/workflows/public-production-smoke.yml`
- `tests/github-workflow-security.test.mjs`

## Verification and blockers

- Repository baseline source inspection: completed for named files, with prior audits consulted; route/RLS/billing coverage remains partial.
- Imports, typecheck, lint, 1,454 unit tests, production build and bundle budget: passed locally on this branch.
- Deterministic discovery benchmark: 5/5 synthetic cases and DOI suffix regression passed.
- Production build still reports existing >500 kB advisory chunks; all remain below configured regression ceiling.
- Hosted browser, staging, two-account, payment, live model and recovery checks were not run. CI browser tests use repository fixtures; the full local Supabase preflight passed, but neither is hosted user acceptance.
- No production environment or credentials were inspected.
- Documentation baseline head: `dc8da73`. Workflow changes: `36f0aa0`, `0940865`; regression test: `fe0844e`. Evidence updates: `af6eab8`, `802a4c3`, `c0719cf`, `9ba1d08`, `716daf8`; CI evidence on code SHA: `99b2611`.
- No production changes were made.

## EYLO-002 continuation (2026-12-01)

- Re-read the live GitHub state and current code branches. `main` is `5bab7685b319b1eb6a1019ddf81d0e7c7be6b976` after #707. #707 changes CI path filters/tests only; its merge triggered the configured Vercel production and GitHub Pages deployment paths, and Vercel was READY on the exact merge SHA. No deployment command was run in this cycle.
- Reviewed #705's broader two-account RLS read probe. Exact head `e927988b12245d9bcb3485bd2622935934fc80d7` passed Build, Product Quality, and EYLO Quality Gate. The regression detects rows owned by a third user; it is not hosted isolation evidence.
- Reviewed #711 and its stacked dependency chain. #711 head `ab3818f73e35e51654d81aa635b0274d87a1f077` passed Product Quality and disposable PostgreSQL preflight. Its full disposable Supabase acceptance is from an earlier ancestor (`13d232b`). #711 depends on #709/#710 and #712 is its child; no child was retargeted or merged.
- Reviewed #712's private-file Knowledge Graph changes. It now selects only graph-required metadata and excludes private descriptions. Exact-head local full check passed (1,481 Node tests, typecheck, lint, build and bundle ceiling), 26 focused tests passed, and exact-head Product Quality passed. The file contents remain unextracted and unindexed.
- Improved #716 in its existing branch, not a duplicate PR: added support and shared human-readable UI labels for book review, conference abstract, data paper, and software paper records; corrected two fixture author lists. Exact source head `96e98ee3744750dce3e37e8cc69b1e8cf8a5e491` passed local `npm run check` (1,452 Node tests and all checks) and focused OpenAlex/publication-type tests (4/4). An earlier browser CI run exposed an unmapped label; the shared label map and browser assertion are corrected, and exact-head CI is pending. Official OpenAlex work-type vocabulary is linked in the technical audit.
- Updated the existing #717 documentation branch for current `main`; merge conflict in `docs/TECHNICAL_AUDIT.md` was reconciled and branch head is now `820f436d00835dfcb41c18b1aeea5a4eccacce43`. This preserves upstream main changes and refreshes the audit, roadmap, security audit, readiness, limitations, and execution state. Exact-head `npm run check` passed: imports, both TypeScript projects, lint, 1,459 Node tests, production build, and bundle ceiling; `git diff --check` passed.
- Updated #705, #711, #712, and #716 PR descriptions with current evidence and branch dependencies. No PR was merged.

### Limits and next step

- Local Chromium E2E is unavailable: `/usr/bin/chromium` points to a missing executable, and Playwright's browser CDN returned HTTP 403. Product Quality CI is the available browser verification.
- The Free Supabase organization has no isolated staging capacity; leaked-password protection requires an owner-managed paid plan. No paid resources, Auth configuration, production data/schema, billing, or infrastructure were changed.
- PR #691's head is an ancestor of current main, so its secret-handling implementation is already integrated; the still-open PR appears redundant and should not receive duplicate code. Next: finish exact-head CI for #716 and this documentation branch, then continue EYLO-002 with a route/RLS/billing authorization matrix and any verified gaps. Retain the NO-GO release posture until hosted and scientific acceptance gates are evidenced.

## Next highest-priority task

Resume EYLO-002 from the existing full-site/security audits and verify current route/RLS/billing state against repository code. Next resolve independently actionable findings; staging quota, organization billing, hosted accounts, and human review remain external blockers.


## EYLO-002 and scientific discovery continuation (2026-12-01, latest)

- Main remains `5bab7685b319b1eb6a1019ddf81d0e7c7be6b976`. PR #707 is already merged. Its workflow-only changes match the repository's automatic Vercel production integration and GitHub Pages deployment workflow; Vercel reported READY on the merge SHA. This review did not deploy or mutate production.
- Completed another source-level billing security improvement in PR #722, branch `fix/eylo-002-webhook-entitlement-validation`, head `8a54a96634e9b2d004ffd0efe25da33403176714`. Checkout entitlements now require matching client reference and metadata owner UUIDs, subscription mode, a subscription ID, and paid/no-payment-required status. Added mocked signed-event regressions. Local focused suite passed 8/8; full `npm run check` passed (1,461 Node tests, imports, TypeScript, lint, production build and bundle ceiling). The tests contacted no Stripe or hosted database. PR #722 is draft and targets main; CI and a preview can run automatically. Production was not changed.
- PR #716 head `96e98ee3744750dce3e37e8cc69b1e8cf8a5e491` passed Build and EYLO Quality Gate, but Product Quality failed on `npm run test:retrieval`: its synthetic OpenAlex result lacked a work `type`, so the new intentional fail-closed filter returned one record instead of two. Corrected the existing test fixture by adding `type: 'article'`; commit `9590398d806921cf4b120859bf4532c894fa77f4`. Exact-head Build passed and Product Quality plus EYLO Quality Gate were running at the last check. PR remains open, based on main at `5bab7685b319b1eb6a1019ddf81d0e7c7be6b976`, and GitHub reports it mergeable. No main merge was performed.
- PR #717 documentation branch remains draft/open and mergeable on current main; its latest head at this checkpoint is `57c0420b2065368a38f75c59a0e87497f0509f2a`. This entry records the subsequent cycle evidence for inclusion on that same branch.
- Stack review: #709 and #710 are now merged in order; #711 remains based on the #710 stack and #712 remains a child of #711. #711 exact head `ab3818f73e35e51654d81aa635b0274d87a1f077` has recorded Product Quality and disposable PostgreSQL preflight passes; full disposable Supabase acceptance is only on ancestor `13d232b`. #712 exact head `830e3d044b64515c5c2853f773ed51e09b311128` has Product Quality passed and local tests; it still excludes file contents from graph indexing. Neither was merged here.
- Vercel's daily free preview deployment limit has repeatedly rejected later preview builds with `api-deployments-free-per-day`. No upgrade, paid retry, or other paid resource was used. #716's current preview comment reports a Ready deployment, which is not a production or scientific-acceptance signal.
- Remaining evidence limits: no isolated hosted staging, hosted two-account RLS, production migration, provider-backed live EYRA evaluation, or human-reviewed scientific accuracy set. Release remains NO-GO. Continue the route/RLS authorization matrix and resolve only reproducible source-level gaps.


### Additional authorization fix (2026-12-01)

- Audited the invitation-accept path and found a time-of-check/time-of-use gap: after validating the pending invitation token, the subsequent privileged PATCH targeted only the row ID. A host could revoke/reissue between the read and update, and competing accept requests could both act on stale state.
- Fixed on draft PR #723, branch `fix/meeting-invite-consume-cas`, head `a1738a6934300b57a3d0fef20450b6421198c473`. The update now compares the invitation hash, recipient, meeting, pending status, and expiry; it requires exactly one returned accepted row before success.
- Focused meeting-room tests passed 4/4; full local `npm run check` passed (1,460 tests, imports, TypeScript, lint, production build and bundle ceiling). The concurrency condition is mocked; hosted RLS and LiveKit remain untested. No production data was changed.
- PR #723 and #722 are separate, reviewable draft changes. Their automated checks/preview results remain pending at this checkpoint. The daily Vercel free preview cap has been exhausted in recent runs; no paid retry or upgrade was used.
- #716 is now at commit `9590398d806921cf4b120859bf4532c894fa77f4`; Build and Quality Gate passed while Product Quality was in progress at the last status read after fixing its fixture. Exact status still needs polling.
- The next autonomous audit remains API auth/RLS matrix, including server-role database writes and race-safe state transitions; release readiness remains NO-GO without isolated hosted validation and researcher-reviewed scientific evidence.


### CI and stack status refresh (2026-12-01, 09:25 UTC)

- PR #716 exact head `9590398d806921cf4b120859bf4532c894fa77f4`: Build, Product Quality (browser plus retrieval), and EYLO Quality Gate all passed. Its earlier Product Quality failure was confined to a missing `type` in a synthetic OpenAlex fixture; local `npm run test:retrieval` also passes after the fixture fix.
- PR #722 exact head `8a54a96634e9b2d004ffd0efe25da33403176714`: Build, Product Quality, and EYLO Quality Gate all passed.
- PR #723 exact head `a1738a6934300b57a3d0fef20450b6421198c473`: Build, Product Quality, and EYLO Quality Gate all passed. It remains a draft pending review; no merge or production rollout.
- Refreshed the multilingual research stack without force-pushes: #713's old head was diverged from #712 (three commits ahead, two behind). Added a merge commit carrying #712 head `830e3d044b64515c5c2853f773ed51e09b311128`; current #713 head is `edc443ab6dc0db6dad70ff49f266c980ec821b38`, mergeable and no longer diverged. The exact combined source tree passed local `npm run check` (1,504 tests).
- #715 was then behind the refreshed #713 parent by three commits. Added a merge commit preserving both branches; current #715 head is `47664f01854c1e0f2d8e42c7c35336f5423758c2`, mergeable and no longer diverged. The exact combined source tree passed local `npm run check` (1,506 tests). GitHub Product Quality was in progress for updated #713 and #715 at the last poll; no live provider retrieval or answer-quality claims.
- Updated #716, #717, #722, and #723 PR descriptions with current evidence. PR #717's latest docs head is `e4a788ccf52d5eb6ccd0d6618284caeb43e85ef0`, draft/open/mergeable on main; its previously recorded Vercel Preview is READY. Documentation branch changes are documentation-only after the full local check at code tree `820f436d00835dfcb41c18b1aeea5a4eccacce43`.
- No production merge/deploy, database/Auth change, live billing action, paid resource, or user-data mutation occurred. Continue monitoring exact-head CI and security-route review; release remains NO-GO without authorized hosted isolation and independent scientific evaluation.


### Main compatibility and parent-stack disposition (2026-12-01, 09:30 UTC)

- Refreshed independent root PR #701 (feat/eyra-semantic-tool-routing) against current main with a non-force merge. Current head `602572474971086e3e49a44afec4db09906503b4` targets main; GitHub reports mergeable. Local full `npm run check` passed (1,464 tests); exact-head Build and Quality Gate passed while Product Quality remained in progress.
- The #711/#712/#713/#715 memory, graph and multilingual stack is not yet a current-main candidate. Its lineage reaches open root PR #692 on main, whose head `e48c3ca4ecc3d9cec1a0a4b12d3d5b9dcd225870` shares merge base `970c4f4e47d781b984ac0c666c8ccd32d2d1d4be` with current main and is 71 commits behind (one commit ahead). Intervening PRs #693/#694/#695/#697/#699/#702/#703/#704/#706/#709/#710 build on parent branches; some report merged only into their parent branch, not main. Therefore PR-level `mergeable: true` for #711/#712 does not establish compatibility with current main.
- The tail of that stack is now internally synchronized: #713 head `edc443ab6dc0db6dad70ff49f266c980ec821b38` and #715 head `47664f01854c1e0f2d8e42c7c35336f5423758c2` include their latest parent branches. Product Quality passed on both updated heads; local full checks passed on their merged source trees (1,504 and 1,506 tests). They remain descendants of the stale #692 root, not main-ready PRs.
- A full main refresh of the whole lineage would require sequential parent merges and exact-head CI across every level. This cycle did not rewrite or retarget that chain; do not merge #711/#712/#713/#715 to main until that reconciliation is completed and reviewed.
- Exact-head CI is green for #716 (`9590398d806921cf4b120859bf4532c894fa77f4`), #722 (`8a54a96634e9b2d004ffd0efe25da33403176714`), and #723 (`a1738a6934300b57a3d0fef20450b6421198c473`); all three named GitHub workflows passed for each. #716 local partial-retrieval test also passed after the fixture correction.
- No merges, production deployment, paid spend, billing, Auth setting or database operations occurred. The current-main root refresh for #701 only changes a feature branch; its automated build/test runs remain separate from any production release.


### Latest stack-root refresh (2026-12-01, 09:40 UTC)

- Refreshed root PR #692 to current main via a non-force merge. Exact head is `18f68ee5975bd59c3b11cf027cd2bfc29df64a18`; GitHub reports mergeable against main. Local full `npm run check` passed on its combined source tree (1,462 tests, imports, TypeScript, lint, production build and bundle ceiling). `git diff --check` passed. Build/Quality Gate CI was pending at the last poll.
- Important lineage limit: #711/#712/#713/#715 still descend from the earlier #692 parent commit `e48c3ca4ecc3d9cec1a0a4b12d3d5b9dcd225870`, so they do not contain the new root/main merge yet. Their internal tail is synchronized and Product Quality passed on #713/#715, but the refreshed root must still be propagated down the parent chain before those PRs can be considered current-main compatible.
- #701 is a separate current-main root at `602572474971086e3e49a44afec4db09906503b4`; local full checks passed (1,464 tests); exact-head Build and Quality Gate passed while Product Quality remained in progress.
- Corrected the #711/#712/#713/#715 PR descriptions and prior technical notes to distinguish root refresh from downstream propagation. Do not rely on the still-green base-relative mergeability fields as proof that descendants contain refreshed main.
- No merges, production deployment, paid spend, billing, Auth setting or database operations occurred. Next work: propagate #692's current-main merge through the remaining open stack in order, or keep those descendants explicitly blocked while continuing independent security work.


## EYLO autonomous continuation (2026-12-01, latest verified)

- Rechecked the current repository and open PR heads. PR #707 is already merged as main `5bab7685b319b1eb6a1019ddf81d0e7c7be6b976`; its path-triggered GitHub Pages/Vercel behavior and deployment implications are recorded in the earlier review. This run made no production deployment.
- PR #716 remains open at `9590398d806921cf4b120859bf4532c894fa77f4`; Build, Product Quality, and EYLO Quality Gate all passed. A dirty local worktree contained the same discovery label/type-fixture changes already present in that remote head, so no duplicate commit was created.
- Root #692 remains current-main based at `18f68ee5975bd59c3b11cf027cd2bfc29df64a18`; exact-head Build, Product Quality, and Quality Gate passed.
- Propagated the #692 refresh into the immediate child #693 with a non-force merge. Exact tree was checked locally: imports, both TypeScript projects, ESLint, 1,466 Node tests, production build and bundle ceiling passed. New remote head: `acef7b8dba88abc07364e44037ad99388cddce2f`; Product Quality was still running at last poll. No downstream branch beyond #693 was changed.
- Re-ran full `npm run check` against exact #711 tree `ab3818f73e35e51654d81aa635b0274d87a1f077`; imports, both TypeScript projects, ESLint, full Node suite, production build and bundle ceiling passed. Exact-head Product Quality and disposable PostgreSQL preflight are green.
- Main compatibility of #711 remains blocked. A local non-mutating merge-tree simulation identified conflicts in CollaborationTools, Habits, Life, StudyPlanner, migration review manifest, complete-products integration SQL, Life workspace tests and reconciliation-manifest tests when refreshing its base. No remote base/head ref was changed; resolve these conflicts semantically and rerun exact-head validation before landing.
- PR #701 remains a separate root at `602572474971086e3e49a44afec4db09906503b4`; its Build, Product Quality and Quality Gate passed. PRs #722 and #723 retain their earlier verified webhook-entitlement and invitation-CAS fixes, with exact-head checks green.
- No merges, production deployment, hosted migration, production data/Auth/billing change, or paid resource was used. Next: continue the stack refresh through the open descendant chain where conflict-safe, while selecting an independent security or scientific quality task if a base branch needs manual semantic reconciliation.


### Current-main billing security follow-up (2026-12-01)

- Current `main` is `0acb61f3d020f8acb5b5c389ea9ece6bae2810da`. The earlier checkpoints above predate the merge of PR #692; use this SHA for current-main comparisons.
- Extended draft PR #722 (`fix/eylo-002-webhook-entitlement-validation`) with a UUID-format check on `metadata.user_id` for `customer.subscription.created`, `.updated`, and `.deleted` events. Invalid, blank, non-string, or malformed owner metadata is acknowledged without calling the billing entitlement RPC. The checkout owner checks remain in place.
- Added signed webhook regressions for invalid subscription-owner metadata and the valid owner path. The focused webhook suite passed 9/9; after a non-force merge of current main, `npm run check` passed on code tree `8ae04622b250c65fbb0334d5e3b5ce28a01cb897` (imports, both TypeScript projects, ESLint, 1,469 Node tests, production build and chunk ceiling). No Stripe or Supabase requests were made; fetch calls were mocked. The local release manifest remained unstamped because no release SHA was provided.
- The updated branch is prepared to carry current main and the security change; GitHub checks for the new exact head are pending. Keep PR #722 draft; no merge or production rollout occurred.
- A local integration simulation for PR #724 confirmed it is not a single-file consent fix: it includes the #693–#712 stack and conflicts with current main in CollaborationTools, Habits, Life, StudyPlanner, the migration-review manifest, integration SQL, and two test files. Main already contains newer atomic workflow and project-creation migrations from #696 and #698. Do not combine PR #724 wholesale; next step is a selective, duplicate-free integration review.
- Release posture remains NO-GO: isolated hosted staging, hosted two-account RLS, migration-history reconciliation, and independent human-reviewed scientific evaluation are still not evidenced.

## EYLO consolidated continuation: career feed conflict (2026-12-02)

- Continued on the existing local `codex/eylo-execution-baseline` candidate, fast-forwarded from the tracked candidate branch to current `main` (`6abaacdef7035250b3efa66f17fdeb45694d5fda`). No duplicate PR was created, no branch was pushed, and no merge or deployment was performed. The open career-feed PR #619 conflicted with `main` at `remotive-jobs.json`; its merge base is `2a80139274556284c2288a2e6f787126d2f9eef4`.
- Compared the ancestor, main, and PR snapshots. Retained the newest successfully retrieved provider snapshot from PR #619 (`2026-12-01T23:51:09.167Z`), 16 unique stable provider IDs, rather than unioning old records. Its exact source was `origin/pr-619:remotive-jobs.json` at `e94895d320290643c8178f78d9b124136853ae7c`. The latest snapshot has six worldwide and ten geographically restricted listings; seven explicitly USA-only IDs remain ineligible for Europe. Original links, publication dates, location restrictions, salary descriptions, and employment types are preserved. Missing values remain missing. Old main-only listings are not carried forward as current.
- Removed the redundant root snapshot from application source; the recurring generated feed belongs on the dedicated `career-feed` branch. The existing once-daily workflow is the only recurring job-feed writer found. Provider ingestion now validates then atomically replaces a same-directory snapshot; failures and simulated interrupted writes leave the previous valid feed intact. API responses expose retrieval age and staleness. A shared parser normalizes and deduplicates by stable provider ID, drops expired deadlines, checks source attribution, and adds review flags for applicant-payment language and description inconsistencies. Frontend eligibility distinguishes worldwide, restricted, and unspecified remote locations; Europe filtering excludes USA-only roles. Existing provider attribution links remain visible. No applicant CV or search query is sent to Remotive.
- Regression coverage includes duplicate IDs, malformed JSON and merge markers, stale snapshots, expiry, missing fields, geographic eligibility, provider failure, failed atomic replacement, source links, applicant-payment flags, and USA-only restrictions in the Europe feed. Other generated feeds/workflows were inspected; no second recurring feed snapshot or similar conflict-prone application data file was found.
- Code commit: `30833c982c905557d82e02c0bf5db35d5d788a73` (`fix(careers): harden provider feed reconciliation`). Local `npm run check` passed: import resolution, both TypeScript projects, ESLint, all 1,483 Node tests, production build, and configured chunk budget. Focused command `node --test tests/remotive-career-snapshot.test.mjs tests/careers-api.test.mjs tests/careers-search-regressions.test.mjs tests/general-career-listings.test.mjs` passed 31/31. `git diff --check` passed. `npm run test:e2e:careers` remains blocked because `/usr/bin/chromium` points to a missing executable; browser CDN access had previously returned HTTP 403. The build retains existing advisory large-chunk warnings, all below the configured regression ceiling.
- External API policy review: Remotive documents a maximum of four API requests per day, a 24-hour listing delay, and source attribution/link requirements. The existing daily refresh stays within that limit. No extra provider calls were made for user searches.
- No production data, schema, credentials, billing, hosted service, deployment, or paid resource was changed. GitHub CI/preview was not triggered because this candidate was not pushed. A hosted/browser acceptance run remains outstanding.

### Consolidated candidate continuation — provider and production-boundary hardening (2026-12-02)

- Continued the same local `codex/eylo-execution-baseline` candidate from current-main base `6abaacdef7035250b3efa66f17fdeb45694d5fda`; no second PR or remote branch was created. Career-feed reconciliation remains in code commit `30833c982c905557d82e02c0bf5db35d5d788a73`; selective #708, #723, #705 and #716 contributions are in `43341ce792aa2bf8597d425bcb359d489862f99b`. This continuation adds commits `6be5495a06266cd887da690746423026be2610ca` and `53d16912721a282cca8fd8d35922921de6a2b413`.
- Provider boundary fixes: convert internal dotted EYRA tool identifiers to provider-compatible names, map returned names back before authorization/execution/preview handling, and preserve canonical tool identities in action records. The Responses API accepts only function names matching `^[a-zA-Z0-9_-]+$`; its maximum is 128 characters. EYLO names stay below the limit after conversion. API quota reservations now reject malformed payloads, nonnumeric or unsafe usage counts, transport failures and HTTP errors before model work.
- Production boundary fixes: Stripe test billing and webhook handling require explicit matching staging project identity, test-mode credentials and flags, and are always disabled when `VERCEL_ENV=production`; webhook events must explicitly be test-mode (`livemode=false`). Canonical EYLO production hosts and production serverless functions reject any Supabase tenant other than the reviewed EYLO project. Baseline site security headers now have a config regression test.
- Verification on the exact code tree before the two commits: `npm run check` passed 1,497/1,497 Node tests, import checks, both TypeScript projects, ESLint, production build and the configured 683.6 KiB per-chunk ceiling. Career-focused `node --test tests/remotive-career-snapshot.test.mjs tests/careers-api.test.mjs tests/general-career-listings.test.mjs tests/careers-search-regressions.test.mjs` passed 31/31; provider/security/AI-boundary focused suite passed 89/89 before the final staging-production and numeric-string assertions. `git diff --check` passed before each commit. No external API or hosted database calls were made; tests use mocked responses. The complete suite was rerun after final code changes and passed.
- Current exact local candidate code SHA: `53d16912721a282cca8fd8d35922921de6a2b413`. It includes the earlier base and selected integration commits on one branch. No merge, push, deployment, paid workflow, production change, real payment or hosted migration occurred. The local release manifest remains unstamped because no release SHA was provided; `npm run check` reported this explicitly.
- Continuing limitations: the browser career E2E is blocked by missing `/usr/bin/chromium` and prior browser-download HTTP 403; hosted two-account RLS, hosted staging, migration-history reconciliation, database migration execution, recovery drill, human-reviewed scientific accuracy and authenticated end-to-end product acceptance remain unverified. The full 140-PR inventory was enumerated but not exhaustively audited diff-by-diff; only selected high-priority contributions have explicit semantic dispositions. The prior private NEXORA ledger names a candidate branch/head that is absent from this checkout and not found in GitHub branch search; preserve this actual candidate and correct the ledger rather than claiming the unavailable head is recovered.
- Release decision: HOLD for merge and NO-GO for private/public beta or paid launch until the outstanding isolation, migration, scientific, recovery and browser acceptance evidence exists. No extra costs, production operations or remote repository writes were incurred.


## EYLO blocker-elimination continuation (2026-12-03)

- Rebuilt one current-main-based integration candidate after the supplied SHA `e48ef81c65df3243ecef59910bd6685d74c6cd01` and the prior local branch were absent from the fresh checkout and GitHub commit lookup. Candidate code commit: `039ba2b908e9122d901efa986d8456fc6cf2a761`; lockfile SHA-256: `7d77a0636f026273d52e02e2e7cf64540565266a9be1aba066af225dddae45b0`. It carries #739, #742, #754, #755 and #756, plus only the reliability changes from #753; the pilot scorer remains separate. Data Lab precision correction is retained from #755 without duplication.
- Fixed the Discovery source-coverage control-flow defect: `diversifyPapers` had sorted the round-robin selection by score afterward, undoing provider diversity. Preserving the relevance-filtered prefix is covered by a new synthetic unequal-score regression. This does not yet verify the live robotics/ageing diagnostic.
- `npm ci` succeeded; `npm run check` passed on the code commit (1,731 tests; imports, both TS projects, lint, production build and configured chunk budget). `npm audit --json` reported zero vulnerabilities across 680 dependencies. Package lock unchanged from the integrated candidate.
- Playwright Chromium download received HTTP 403 from the supported CDN; system Chromium wrapper targets a missing executable. Docker, Podman, PostgreSQL CLI and Supabase CLI are absent. GitHub CI must provide browser and disposable PostgreSQL execution; combined exact-head checks are pending the candidate PR.
- Supabase is read-only and no staging target exists. The active `eyloai` project `kbzjngpzxpniaumlupaa` has a sole `main` branch marked `MIGRATIONS_FAILED` and sharing production identity; existing history review identifies `Remote migration versions not found in local migrations directory`, but the connector did not reveal the exact failed version. No remote mutation or production operation occurred. See the updated execution ledger for the acceptance matrix, known provider/release evidence and consolidated owner actions.
- Vercel's docs-only #756 deployment is READY (`dpl_3VDtYbAjT9aSN88FJMeDWoutCupM`, `2026-12-03T16:41:01Z`); it is not candidate application evidence. No manifest/server SHA was verified and no production deployment occurred.
- Decision: local integrated candidate GO; hosted/alpha readiness remains NO-GO pending exact-head CI, isolated staging, hosted identity/isolation, browser acceptance and independent human review.


## Scientific version candidate increment (2026-12-15)

- Base: `b15c91c136bc8b190a5a7531836037e6fd79753b` (merged #1011). Existing #89 covers broader metadata reconciliation; this increment is deliberately limited to an unverified cross-version warning, not canonical publication merging.
- Added a conservative same-title, same-author, nearby-year arXiv/publisher candidate marker, displayed in public and authenticated Discovery and retained in future benchmark snapshots. Distinct identifiers and relevance ranks remain unchanged. No inference from titles alone or missing author metadata.
- Added deterministic tests for positive and negative cases, stale flags, input immutability and order preservation. Full repository checks, hosted acceptance and a fresh live benchmark have not been run in this connector session. This is not a verified deduplication or latency improvement.
- Remaining next work: inspect explicit source-provided version links; compare the full benchmark with adjudicated human labels; review open integration PRs before further modifications. Overall transformation remains incomplete; no production operations authorized.

- Follow-up exact-blob focused verification: copied the committed identity module (Git blob `8b1a4384dcc29d69011ddd18d0153c00e40bba47`) and new tests (Git blob `8ffe77cc08267d4322c272388c1d17309aef1d28`) to an isolated local directory and confirmed both hashes. Node v22.16.0 `node --test tests/scholarly-publication-versions.test.mjs`: 3/3 passed. This is not a full checkout or Node 24 CI run. Direct Git clone access failed due to DNS resolution; no dependencies, browser tests or hosted environment were exercised. Draft PR #1012 contains this change.


## Offline shell bounded preparation (2026-12-15)

- Base `3febd198329b0029cf7cc381bf384c283b108b4b`. Prior PR #1012 Product quality job 152436852174 timed out waiting for the offline shell confirmation. #1013 job 152438526836 failed the catalog cloud metadata deletion assertion; both Build and EYLO Quality Gate succeeded. Root causes of those browser failures are not yet established.
- Added bounded registration, activation and acknowledgment to Offline shell preparation; closes both message ports, rejects nonpositive acknowledgment and distinguishes a saved encrypted vault from unverified static shell. Does not loosen account locking, encryption or cache policy.
- Added synthetic helper regression tests; full CI and browser acceptance remain pending. No claim that this fixes the original browser failure until a clean browser rerun.
- PR #1018 adds query-level bootstrap reporting; CI queued when inspected. Human grades, hosted acceptance, catalog deletion failure investigation and full product integration remain open.

- Exact Git blob copies verified locally: `f3891808b7d322333085fd55b243f3b06ddd0fd1` (helper), `d8c10f11050393d415fa153a048f36388a1ea0c8` (tests). Node v22.16.0 `node --test tests/offline-shell.test.mjs`: 4 passed, 0 failed. These are isolated synthetic tests, not the Node 24 repository suite or an actual offline reload. PR #1019 remains draft pending CI.

- Follow-up PR #1020 (`e8ad392d03b40abb8c7b95d1441046a6bee63a49`) adds exact owner-scoped Data Catalog deletion readback with session revalidation and corrected browser fixture. Exact-blob isolated catalog tests 6/6 passed on Node 22. PR #1018 exact-blob isolated bootstrap tests 4/4 passed on Node 22. Neither browser failure has been established resolved; all full Node 24 CI and hosted acceptance remain pending. No production operation was performed.

## 2026-12-15 — evidence-backed full-platform progress audit (interim)

- Audited immutable main `2c1b0ebfb81fe6faa56bc85e26c2ad5cfda3060c`; see `docs/EYLO_FULL_PLATFORM_PROGRESS_AUDIT.md`. This entry supersedes the older draft/queued descriptions for the 13 named changes only; older historical evidence retained. 12/13 named PRs merged, #1036 open; 3/13 returned all-success CI workflows. No merges or deploys authorized in this audit.
- 77/77 mapped product source/test files present; 70/77 mapped route sources; stored acceptance NOT_RUN for all 77. No platform-completion percentage defensible. All 77 rows with evidence/remaining work in audit.
- Re-ran exact-main helper/test blobs on Node 22: 27/27 focused tests; statsmodels 0.14.6 independent common/DL point estimate/Q/SE/tau² comparisons 3/3. Full repository commands and hosted/browser acceptance unverified (local git DNS blocked).
- P0: #1028 Gate and Product quality fail existing duplicate Precision@10 fixture (id:w10 outside pool) while README permits pooled labels. Reconcile explicit top-k and pooled scoring contracts; full CI next. Main push checks queued at capture.
- Production alias READY at bf7063e8687f2408168a9cc70337e1a722e6293b, not audited SHA. Supabase 54/54 public tables RLS enabled; 25 remote migration versions vs 53 repo files, only 2 exact matches; consent-memory tables absent from public inventory, security advisor leaked-password protection WARN. Do not blindly replay migrations. No hosted mutation; isolated staging and human scientific review outstanding.
- Next: benchmark regression reconciliation; exact-head CI and release gate; reviewed schema reconciliation and two-account staging; acceptance matrix and human benchmark before further broad feature work. Overall transformation IN PROGRESS / release NO-GO.

### Closing-window CI and PR refresh

- Exact audited main Product quality run 49525198133/job 152474833031 now FAILED, core regression step: one discovery pool case and four EYRA approval-handler cases (503/AGENT_LEDGER_UNAVAILABLE instead of expected exact-write outcomes). Source inspection finds run/action insert fixture responses missing newly required request_hash/status/tool_name/arguments_hash. Reconcile fixture and real PostgREST contract without relaxing fail-closed checks; P0 alongside #1028. Full details and logs in audit section 10.
- Newly opened #1038 semantic-memory primitive, #1039 broader Research OS, #1040 cross-project graph and #1041 source inventory remain draft, CI queued at capture. Resolve #1036/#1039 and #1037/#1038/#1039 overlap; reconcile #1041 tracker with #1042 audit. No application changes or merges. Exact main remains the pinned audit SHA at last branch check. NO-GO.

### P0 follow-up — 2026-12-15

- #1044 (branch chatgpt/fix-benchmark-pool-contract-20261215, latest head 7de6779b34e52531a614061c5547a2e76d48c631) implements an explicit frozen comparative candidate_pool while default scoring remains strict top-k; templates, independent review and scorer share pool membership validation. Duplicate-credit test retains original expected result with explicitly declared independent pool; foreign/missing labels and duplicate candidates fail closed. Native Node 22.16.0 focused tests 13/13 passed on exact blobs of scorer 642c6943905087038345b21edeaec9dfd2cda6b0, tests 3a2027ed5e31c117a030e7c1063f58a107de7724 and 27688b5c281966c418aeba5cfa7975414ad6b213, dependency 8b1a4384dcc29d69011ddd18d0153c00e40bba47. Added separate comparative independent-review regression in follow-up; it has not yet been executed locally. Full CI and CLI integration unverified.
- #1045 (head 4ddff27bca7b1bb98c160e288d2f2ad758a6f4f3) aligns approval mock insert receipts with exact run fingerprint/status and action tool/argument fingerprint required by #1031. All prior expected outcomes retained; added two negative tests for malformed receipts before workspace mutation. No application or authorization logic changed. Full handler tests have not been executed locally; CI and hosted PostgREST contract pending.
- Both P0 fixes are draft PRs, not merged. Main remains NO-GO until integrated exact-head CI passes and staging/release acceptance is available. No deploy, migration, or feature activation. Next: verify both full checks and resolve remaining failures; then read-only schema reconciliation and isolated staging acceptance. Do not duplicate #1036/#1039 or #1037/#1038/#1039.

### Hosted schema reconciliation checkpoint — 2026-12-15

- #1047 head 2deffe2230e83b8f63fa4e3b4ecfd06ed432676c: read-only hosted metadata preflight, JSON evidence and seven remediation batches. 25/28 selected named objects absent, 5/7 exact RPC signatures absent (atomic team invitation/role/removal, recurring task and project with papers). Existing EYRA schema preflight: four tables present with RLS; no anon table access; authenticated ledger writes denied, service_role ledger writes allowed; conversation snapshot RPC security invoker, authenticated only among checked client roles. Billing RPC signature present, service-role execute only among checked roles; body not verified. These are configuration observations, not live authorization or semantic equivalence tests.
- No production schema, data, migration history, billing or feature flags changed. Reconcile historical fingerprints and exact definitions, then verify fresh/upgrade disposable DB and isolated staging before any approved production changes. #1044/#1045 remain candidates pending CI; release NO-GO.

### Migration fingerprint refresh — 2026-12-15

- #1047 merged externally; pinned main c8639cc60d957d94cdbd9ba6c54f5042bd0f5db6. #1049 adds exact registry metadata and 53 local SQL fingerprints: 2 exact, 19 alias candidates with identical content, 1 same-name divergent SQL, 3 restore entries without local content match. 32 local files lack matching remote fingerprints; legacy duplicate version 20260803. 44 historical hashes reused only for identical Git blobs; 9 newly computed. No schema equivalence, history repair or migration execution. Native CLI and isolated staging remain unverified.
- #1046 is a parallel TEST ONLY aggregate for #1037/#1044/#1045; do not merge. Reconcile CI before individual changes. Release remains NO-GO.

### Benchmark evidence integrity follow-up — 2026-12-15

- #1044 latest head f157a0b01a798a2ac4ff35d126ebb9c14faa1baa: direct scoring binds query/title/year/URL to the frozen candidate metadata, requires judgment justification, rejects empty snapshots and refuses to overwrite inputs or existing reports. New CLI integration tests exercise direct and independent/adjudicated workflows and invalid inputs. Native Node 22.16.0 16/16 passed (13 scorer + 3 CLI tests); nine involved Git blob hashes verified against exact head tree. Synthetic cases, not human validation. #1046 is pinned to older #1044 head; combined validation must account for the newer commit. No merge or deployment. Local PostgreSQL/psql/Docker/Supabase CLI unavailable; staging remains unverified.

- CI follow-up: #1045 Product quality run 49528372331/job 152485815416 reports 2465/2466 core tests passing, including all previous approval-handler failures and both new negative receipt tests. Sole remaining core failure is the duplicate benchmark pool test on base, separately addressed in #1044. Full workflows still failed; verify combined current heads, hosted contracts and browser acceptance before release.

### Continuous execution — power planning, staging guard and evidence reconciliation (2026-12-15)

- Main c8639cc60d957d94cdbd9ba6c54f5042bd0f5db6; #1039 and #1047 merged externally. #1039 includes a distinct funnel implementation, dataset discovery, notebook export and other research workflows; #1036 overlaps and must be reconciled, not blindly merged. Full merged-main acceptance remains unverified.
- #1050 head 3287ec29d69e2d1dc6a57b5c0739940bec301a69 adds prospective local known-population-SD two-sided z-test power/sample size, one sample and two independent equal-sized groups. Exact helper/test blobs 835923b752a4ab39d78e03dfe848654e315c9566 and 14fa027c72745400babb0e2d228c49c46fcbcc56; Node 22.16.0 4/4 passed; six SciPy reference vectors and four statsmodels cross-checks. Further seeded 500-case SciPy comparison: 499 supported, one correct cap rejection, maximum absolute power error 5.79e-14; isolated helper TypeScript 5.8.3 strictNullChecks passed. Full UI/CI and other power models remain pending.
- Staging safeguard branch chatgpt/staging-schema-target-isolation-20261215 head c42798b5ce2199edbd117a2ad64a44a47ffba1e0 implements shared target check and matching unexpired authenticated JWT-shaped configuration validation before HEAD probes. Native Node 6/6 passed on verified blobs 7b67ff960d604b161a55aa03855929082791c877, 88eacc874afc08ad1276f4677839e16e40b5f146, ab3f44f168bdd152b4e8f794eb361ae01b277e2b. Local claims inspection is not signature authentication; PostgREST must validate. GitHub create PR failed internally twice; checked no PR exists for head, branch retained. No actual staging probes. Connected project list contains production EYLO and inactive unrelated job only; no approved isolated staging.
- #1044 f157a0b focused native tests rerun 23/23 including 7 independent-review tests (exact additional blob 4a964b4c025681f9cad17581cdb8b09d482da844). #1045 2465/2466 core with all approval tests successful, base scorer regression only. #1037 current head 2465/2470; same five base regressions. #1046 latest observed head d60ae6c58cec2d60e3a411f5d5b21a08bc6e7b53 is test-only aggregate covering current #1044/#1045 and five other candidates; pending/queued, do not merge. No full combined acceptance.
- Ran exact existing backend-contract-readiness.sql blob cbed83d461e8c5dfa7bc40ac4ef21c14839dce8f on production catalog metadata: 10/10 expected RPC signatures absent, 2/2 memory tables absent, 2/2 supervision columns absent. No live RPC invocation, user data or writes.
- #1049 follow-up 1e7b68903e47966d3d3750ec8b69b130d9e2e27d adds read-only security_hardening divergence metadata: 12/12 relations RLS enabled, 35 policy rows, validated id=user_id and NOT NULL columns, checked helper grants. Historical SQL divergence remains, no cross-account behavioral proof. No migrations, history repair, feature activation, merge or deployment performed in this execution.
- Remaining P0: latest combined CI and disposable replay, resolve regressions, create staging PR when connector permits, semantic definition checks for three unmatched restore groups and staged remediation; isolated staging and dedicated test accounts remain external dependencies. Continue original master sections 1–23; all 77 functional acceptances and real scientific human labels remain unverified. No completion percentage or production GO.

### Integrated CI recovery and scientific model extension — 2026-12-15

- #1046 at d60ae6c58cec2d60e3a411f5d5b21a08bc6e7b53: [Product quality job 152496812291](https://github.com/panagiotagrosdouli/eyloai/actions/runs/49531531144/job/152496812291) passed 2558/2560 core tests. All five original main regressions are absent from this combined failure list. Two remaining failures: discovery-snapshot fixture missing now-required note; project template disclaimer regex case/wording. Parallel changes already correct both: #1044 head 34d980d2875ed35e8ae5700f6c3957aa3c60c6f6 adds negative missing-note assertion then explicit synthetic justification; #1048 head 68628f89912b99605714374262703f2404edd40c contains the required disclaimer. Do not duplicate these changes; fresh exact combined CI still needed. #1050 separate CI 2497/2502 with five known base failures, not new power-helper failure.
- #1052 now created for staging guard branch c42798b5ce2199edbd117a2ad64a44a47ffba1e0. Native Node 22.16.0 rerun: 6/6 passed and three Git hashes matched. #1050 rerun: 4/4 passed and two Git hashes matched. No staging access or hosted RLS acceptance.
- #1053 head 6a24cf51412c2d870591f5843a30a1221e6f920e adds Paule–Mandel random-effects model to existing Data Lab synthesis UI; solves generalized Q=k-1 with nonnegative tau² and bounded bisection; rejects nonconvergence/unrepresentable weights. Native Node 22.16.0 helper tests 3/3 passed, four independent statsmodels 0.14.6 reference cases plus scale/translation invariance and invalid inputs. Exact helper/test blobs fa6edd0f693a18d27bfa34812325e0e88dbfe80b and f7363bac1e29916e7419e618d330624cf2920a8b; isolated helper TypeScript check passed. Added integration test, not yet executed locally. Plug-in normal CI only; REML/HK/prediction intervals remain incomplete. No merge or deployment.

# EYLO AI + EYRA execution ledger

Snapshot recorded 2026-12-03 (UTC). This ledger records observed work and evidence from the current engineering session. It is not a release attestation.

## Repository state

- Starting checkpoint supplied by the requester: `957ed32032bed93f99ea5606e58a4cd24da56986`.
- `main` advanced during this session through PR #752 to `72f7c67834f5f30e0d25f551aa4ac4a9ab052566`; the local checkout was refreshed before candidate branches were integrated.
- The branch inventory contained 689 remote branches, including 268 already merged and 421 not merged at the initial scan. 137 open PRs were present. Every non-merged open-PR head mapped to an open PR; 284 remaining unmerged branches had no open PR. No branch was deleted because its unique work had not been established as redundant.
- This was an inventory and targeted triage, not a line-by-line code review of all branches or PRs.

## Candidate work and verification

| Work | Evidence | Current disposition |
| --- | --- | --- |
| PR #739 — validate atomic team-invite, project, and recurring-task RPC receipts | On exact candidate tree based on `main` `72f7c678`, `npm run check` passed: import resolution, both TypeScript projects, ESLint, 1,722/1,722 tests, production build, and configured JavaScript bundle ceiling. Review found and removed a duplicate invitation-acceptance RPC; a regression assertion enforces one call. | Updated exact head `deb56c37ba261338556ad148eea66f36dc318550`; draft PR remains open. Browser failure reproduced twice at Habit completion because synthetic authenticated user IDs used UUID version `0000`, which the RFC-UUID receipt validator correctly rejects. Updated fixtures to valid UUID v4 identities; the corrected exact-head browser workflow and all other GitHub checks now pass. Vercel status remains `build-rate-limit`; no Preview deployment exists for this exact head. Do not merge until exact-head Preview evidence is available and the deployment check is resolved. |
| PR #742 — production dependency update | `npm ci` and `npm run check` passed on the updated candidate based on `72f7c678`. GitHub build, full local Supabase acceptance, build-and-benchmark, imports, disposable PostgreSQL preflight, and verify checks passed. | Open and mergeable. Vercel Preview is blocked by the account/project build rate limit. No merge performed while that deployment check is failing. |
| PR #753 — closed-beta pilot scorer and protocol | Local `npm run check` passed: 1,719/1,719 tests, build, typecheck, lint, import checks, and bundle ceiling. Separate E2E attempt could not run locally because Chromium was unavailable; Playwright's browser download endpoint returned HTTP 403. | Open draft PR. GitHub build, verify, imports, and build-and-benchmark passed; Supabase Preview was skipped; Vercel Preview hit the build rate limit. This is a pilot framework, not evidence of real participants or a completed pilot. |
| PR #754 — canonical arXiv deduplication and source coverage | Local `npm ci && npm run check` passed: 1,715/1,715 tests and production build/bundle ceiling. | Open draft PR. GitHub build, verify, imports, and build-and-benchmark passed; Supabase Preview was skipped; Vercel Preview hit the build rate limit. Baseline discovery evidence still records one query below source-diversity coverage; no live retrieval improvement is claimed. |
| PR #738 — multilingual clinical research routing | Compared the old branch with current `main`; the Greek/Greeklish route corpus and the 28-case scientific intent corpus are already covered by current `main`'s more specific request-kind classifier. PR #747, now merged, also fixed the experiment-design/evidence-search regression. | Closed as superseded; no unique unmerged behavior was dropped. |
| PR #724 — consented EYRA memory integration | Confirmed the feature commits are ancestors of `main` through merge PR #711 (`51d841e20028b87f7461c73fa4ee76caad11b89e`). Current main also contains later account-boundary, cross-language retrieval, migration, and replay-fixture changes. | Closed as superseded with rationale recorded on the PR; source branch retained. No hosted database was changed. |
| PR #755 — Data Lab precision, palette accessibility, release identity probe | Exact head `572a69f2e935fc6fc2eecdbea23a486d39b17cd3` passed local `npm run check`: imports, both TypeScript projects, ESLint, 1,717/1,717 tests, production build, and configured chunk ceiling. GitHub Build, EYLO Quality Gate, and Product quality workflows all passed. `git diff --check` passed. | Open draft. Vercel status is `failure` with `build-rate-limit`; no deployment evidence. Keep unmerged until a successful exact-head Preview/check is available. |

## Release gate

- On `main` `72f7c67834f5f30e0d25f551aa4ac4a9ab052566`, `npm run release:readiness` returned `NO-GO` at `2026-12-03T16:07:42Z`; all 15 acceptance domains were `BLOCKED`. This gate was evaluated on `main`, not on the newer unmerged PR candidate.
- Missing prerequisites include an authorized isolated staging database, owner confirmation and independent identity verification, an immutable Preview deployment bound to the reviewed commit, and current sanitized hosted acceptance evidence. The checked-in readiness report does not yet record verified Vercel identities.
- A read-only Supabase connector inventory found an active project named `eyloai`, but its only listed development branch (`main`) reported `MIGRATIONS_FAILED`. No database or branch was changed; this branch is not accepted as healthy staging evidence.
- A separate read-only Vercel inventory identified project `eyloai` (`prj_yiujFufSKIRnlmZUr9WG7jgf7qKL`) under team `team_IUkyJtLhpTRBaUikmCSYHBDn`. A Preview deployment for prior PR #739 head `498163828c2297f9b5805ace32bef37022c4910c` was `READY`; no deployment exists yet for current candidate head `deb56c37ba261338556ad148eea66f36dc318550`. No deployment was promoted or changed.
- Synthetic browser fixtures and local database checks do not establish hosted RLS, real-user isolation, production operations, scientific validity, or live-provider acceptance.
- No production database, production migration history, paid infrastructure, live payment, or production deployment was changed. No real pilot participants or responses were created.

## Decisions at this snapshot

| Milestone | Decision | Basis |
| --- | --- | --- |
| Development build | GO for the verified local candidate build | Production bundle built and passed its configured chunk ceiling. This does not mean the candidate is merged or deployed. |
| Local functional readiness | GO for locally exercised candidate workflows | The exact PR #739 candidate passed local `npm run check`, disposable Supabase acceptance, and the complete GitHub synthetic browser/benchmark suite. This is not platform-wide hosted or scientific acceptance. |
| Internal Alpha | NO-GO | No exact hosted staging identity and multi-user acceptance evidence. |
| Closed Beta | NO-GO | Hosted security, privacy, scientific-quality, operations, legal review, and real-participant pilot evidence remain absent. |
| Public Beta | NO-GO | Closed Beta and capacity/operations gates are not verified. |
| Commercial Production | NO-GO | Hosted production readiness, legal review, recovery evidence, and separate payment authorization are absent. |

## Next actions

1. Keep PR #739 in draft until a Preview deployment and Vercel check correspond to its exact head.
2. Resolve the Vercel build-rate-limit condition before merging candidates that require a successful Preview check; do not buy a paid plan without approval.
3. Keep PRs #742, #753, and #754 open pending their stated deployment and review requirements.
4. Continue reviewing useful open PRs and uniquely changed unmerged branches; preserve unreviewed work. PR #755 is locally and GitHub-action verified but remains blocked by Vercel `build-rate-limit`.
5. Obtain explicit owner authorization and exact staging/project identity before attempting hosted acceptance. Do not write to production infrastructure.
6. Update this ledger when evidence, candidate heads, or release decisions change.


## Consolidation and staging continuation — 2026-12-05

### Current main and ordered integration queue

- Current `main` remains `5949157848efbf672d60a50765b8bbbb93dcfd5a`. No PR was merged or promoted.
- The PR inventory was reviewed by changed-file overlap and exact candidate diffs. The useful current integration queue is:
  1. **#812 — DOMPurify security patch:** exact head `0a1a7d86b5a58ab83327d9f2f1ea47f1d3cdc1a7`; lockfile-only resolution from `3.4.17` to patched `3.5.1`; Build, EYLO Quality Gate, Product quality and disposable-PostgreSQL preflight passed. `npm audit --omit=dev` returned zero findings and local `npm run check` passed (1,856/1,856). Highest integration priority; draft remains open for owner/required review and merge authorization.
  2. **#805 — literature and supervision candidate:** refreshed on current main at `e6d4d66fe6dc962c7987032d43a98b8f52b8c5b1`; Build, EYLO Quality Gate, Product quality, full local Supabase acceptance, imports and disposable-PostgreSQL preflight passed; local `npm run check` passed (1,859/1,859). Vercel did not create an exact-head Preview because the configured identity gate has no verified isolated staging identity. Draft remains unmerged.
  3. **#810 — researcher author display:** safely rebased on current main at `5c19f6fa543e804c274f0bcf79b7d1541e220eaa`; local `npm run check` passed (1,856/1,856), and latest exact-head Build, EYLO Quality Gate and Product quality passed. Draft remains unmerged.
  4. **#813 — public EYLO ecosystem journey:** extends the existing landing with the shared 71-entry product directory, category/search interactions, honest public/workspace labels and existing registration/public routes. It preserves current brand assets, hero, page structure and preview. Accessible link names and an E2E card-to-registration assertion were added to this same candidate. Exact head `4a727658b170049f16534af13a6bc1219af4245d` passed Build, EYLO Quality Gate and Product quality; local `npm run check` passed (1,856/1,856). The landing browser workflow did not receive its screenshot output path, so an exact-head follow-up commit set it. Current head: `53266e293b2b28291e18ba05b59a7ccc07e371ca`; its checks and screenshot artifact are pending. Vercel Preview remains canceled by the intact staging identity gate. Draft remains unmerged.
  5. **#811 — this execution ledger:** documentation-only refresh; no production or deployment changes.
- PRs **#802** (DOI duplicate review) and **#803** (PostgreSQL blocking overlap proof) duplicated the corresponding implementation/tests already integrated in #805. Both draft PRs were closed as superseded; source branches were retained. No unique changed behavior was excluded.
- Other broad/stale PR clusters overlap substantially and are not safe to bulk merge. Independent candidates such as #443 (read-only staging preflight), #597 (guarded Files staging acceptance), #627 (scientific/grant provenance), #619 (careers), and #621 (grant workflow) remain separate follow-up reviews. They require source-level validation and staging/release evidence; none was promoted by this queue.

### Staging blocker and owner decision

- Read-only Supabase inventory still shows project `eyloai` (`kbzjngpzxpniaumlupaa`) as `ACTIVE_HEALTHY`; its sole branch `main` is the production project ref and reports `MIGRATIONS_FAILED`. The branch error recorded by the existing reconciliation log is **`Remote migration versions not found in local migrations directory`**. The live migration registry currently lists 25 versions through `20261129163112`; current repository source has 52 SQL migrations. The 2026-12-02 fingerprint artifact is historical and was not treated as fresh proof of SQL equivalence.
- An isolated Free project was rejected by the account’s two-active-Free-project quota. The owner approved the $0.01344/hour development-branch estimate, but Supabase then rejected branch creation because the organization is on Free (branching requires Pro or above). **No branch/project was created and no charge incurred.** The owner chose to stay Free and stop staging for now; no plan upgrade was performed. A separate paid organization/project could unblock staging if designated later.
- Current account Auth security advisor reports leaked-password protection disabled. It was not changed. The owner’s specific next action to enable it is a Supabase Auth configuration change in the project dashboard after reviewing sign-in impact; no Auth/email test identities or inboxes are authorized here.
- Security lint lists five RLS-enabled, policy-free service tables: private account deletion jobs, discovery rate limits, and scholarly provider lease/state/cache. They remain service-only by the existing migration contract; no public policy was added. This metadata does not prove two-account isolation.
- Vercel’s ignored-build check continues to cancel candidate Previews when isolated branch identity and branch-scoped Preview variables are absent. The gate was not weakened and no production alias/configuration was changed.

### Acceptance and release boundary

- PR #813’s successful browser test is a real Playwright/Chromium run on the production-built landing served locally in CI with synthetic backend fixtures. It covers the 71-item catalog search/filter/empty state, landing navigation and registration, day/night/system theme persistence, keyboard controls, routes, and mobile widths. It is not a hosted staging acceptance test or a preview screenshot.
- Auth registration/reset/email delivery, Storage upload and ownership, two-account RLS, hosted workspace persistence, OpenAI/scientific-provider live calls, and Stripe test-mode lifecycle remain **unverified**. No production traffic was used for these tests because staging is unavailable and provider calls can incur quota/cost.
- No production migration, data, Auth setting, billing action, Vercel configuration, deployment promotion, or merge was performed. Release recommendation remains **NO-GO** until exact-head checks, required owner review, safe Preview identity, and authorized hosted acceptance are recorded.

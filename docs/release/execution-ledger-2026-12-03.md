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

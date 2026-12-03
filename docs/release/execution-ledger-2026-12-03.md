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

## Blocker-elimination continuation (2026-12-03, UTC)

### Integrated candidate and recovery

- Exact requested checkpoint `e48ef81c65df3243ecef59910bd6685d74c6cd01` was absent from the fresh checkout, local refs, and GitHub commit lookup. It is not claimed recovered. The preserved candidate starts from current `main` `72f7c67834f5f30e0d25f551aa4ac4a9ab052566`, merges #739, #742, #754, #755 and #756, and selectively takes #753's browser reliability changes only. #753 pilot scoring/protocol code remains excluded. The #753 fixture IDs remain valid RFC UUID v4 values.
- Reproducible code commit: `039ba2b908e9122d901efa986d8456fc6cf2a761` (`fix(discovery): preserve source diversity in results`), parent `8e86961` (the integration merge stack). It includes #739/#742 atomic RPC receipts and dependency update, #754 arXiv identity handling, #755 Data Lab precision and release identity checks, #756 ledger material, #753's dynamic test port/isolation/deterministic cancellation/cleanup, plus the source-diversity correction in this commit. `package-lock.json` SHA-256: `7d77a0636f026273d52e02e2e7cf64540565266a9be1aba066af225dddae45b0`.
- The earlier combined candidate `e48ef81...` and prior local `codex/eylo-execution-2026-12-03` branch could not be found in the repository or GitHub. Data Lab precision work was not lost: it is present in #755 (`572a69f...`) and passed its recorded exact-head CI and local numerical reproducer (pre-fix r=0.9, corrected r=1.0). No duplicate precision fix was applied here.
- This session's `npm ci` succeeded (619 packages installed). `npm run check` passed on code commit `039ba2b`: import resolution, both TypeScript projects, ESLint, 1,731/1,731 tests, Vite production build, and the 683.6 KiB per-chunk ceiling. The new synthetic discovery regression passed as part of the full suite. `npm audit --json` reported 0 vulnerabilities across 680 dependency entries. `git diff --check` passed.
- The source-coverage defect was in `diversifyPapers`: it first selected records round-robin by provider and then sorted the selected records by score, undoing the source balance. The fix preserves the relevance-filtered round-robin prefix; it does not lower relevance thresholds or fabricate provider results. The deterministic regression checks that three matching providers occupy the first three results when OpenAlex's scores dominate. The earlier live baseline (one primary index in the robotics/ageing query) is **not** claimed fixed in hosted retrieval until a bounded live run on an authorized deployment succeeds.

### Browser and database execution

- The supported Playwright Chromium installer was attempted using a repo-local browser path; the CDN returned HTTP 403 (twice). The system Chromium wrapper points to a missing executable. No browser binary was installed and the complete local browser suite did not run. Docker, Podman, `psql`, and the Supabase CLI are unavailable in this execution environment. Existing GitHub Actions use browser installs and disposable PostgreSQL; exact integrated-head results are pending a PR run.
- Read-only Supabase inventory: active project `eyloai` (`kbzjngpzxpniaumlupaa`) is healthy at project level; its only listed `main` development branch reports `MIGRATIONS_FAILED` and shares the production project reference, so it is not staging. The unrelated `job` project is inactive. No isolated staging project exists in the connected account. Existing migration review documents the branch replay error as “Remote migration versions not found in local migrations directory”; the connector did not expose a failed version or branch log, so an exact failed migration/root cause beyond this history mismatch is unverified. No remote write was attempted.
- The production migration list ends at `20261129163112`; there is no authorized staging target to replay pending migrations. Production migration history includes the known historical `security_hardening` SQL divergence documented in `SUPABASE_APPLIED_SQL_RECONCILIATION_2026-11-20.md`. No migration repair/replay is safe without reconstructing the exact history on isolated staging.
- Read-only Supabase advisory snapshot: health issues none at `info`; security advisor reported leaked-password protection disabled and RLS-enabled, policy-free service tables (including scholarly coordination/cache tables). Those tables are intentionally service-only under the checked-in contract; no policy or production change was made. Owner must decide whether to enable the Auth leaked-password setting after reviewing sign-in impact.

### Vercel and remote CI

- Read-only Vercel inventory confirmed project `prj_yiujFufSKIRnlmZUr9WG7jgf7qKL`. A docs-only #756 deployment (`dpl_3VDtYbAjT9aSN88FJMeDWoutCupM`) reached READY at `2026-12-03T16:41:01Z`, after the recorded retry time; this is evidence the account completed a deployment, but **not** app acceptance, staging-variable validation, or candidate identity. The app Preview quota/configuration remains unverified. Do not treat this deployment as a candidate release.
- PR heads #739, #742, #753, #754, #755 and #756 had the GitHub workflows recorded in the previous section green at their respective heads; Vercel rate-limit failures on code PRs remain separate. This does not substitute for exact-head checks on the combined candidate. Candidate PR workflow and Vercel status are to be recorded after remote push/PR creation; no merge or promotion is authorized.
- Deployment manifest identity and server release SHA were not verified for the integrated candidate. No production deployment or deployment protection/check setting changed.

### Acceptance matrix — integrated code candidate

| Domain | Implementation / local evidence | Exact-head CI | Hosted or human acceptance | Classification |
| --- | --- | --- | --- | --- |
| CI | `npm run check` passed on `039ba2b`; audit has zero advisories | Pending combined PR head | N/A | HOSTED_VERIFICATION_REQUIRED |
| Authentication | Existing auth/session/recovery regressions included in 1,731 tests; browser suite blocked locally | Pending combined PR | Registration, recovery, expiry and invalid credentials need hosted synthetic browser run | HOSTED_VERIFICATION_REQUIRED |
| Isolation | Owner-scoped operations and atomic RPC receipt regressions passed locally | Pending combined PR | Two hosted accounts and foreign read/write denial unverified | HOSTED_VERIFICATION_REQUIRED |
| Files | Import/export, metadata and access-control tests are in suite | Pending combined PR | Storage upload/version/isolation hosted checks unverified | HOSTED_VERIFICATION_REQUIRED |
| Projects | Atomic project receipts and stale-write checks passed locally | Pending combined PR | Hosted persistence/collaboration unverified | HOSTED_VERIFICATION_REQUIRED |
| EYRA | Existing mocked request, stream/cancel, history, budget and permission tests remain in suite | Pending combined PR | Authorized provider, hosted streaming/history, budget and failure recovery unverified | HOSTED_VERIFICATION_REQUIRED |
| Research | arXiv identity and source-diversity correction have deterministic regression coverage; live diagnostic had 4/5 passing | Pending combined PR | Live provider coverage/DOI and partial-source messaging require one bounded run after staging; provider 429s observed | EXTERNAL_PROVIDER_BLOCKED |
| Scientific quality | #755 precision fix retained; synthetic numerical reproducer reported r=.9 before and r=1 after; local suite passed | #755 prior exact-head CI green; combined head pending | Two independent domain-expert reviews and claim-level judgments absent | HUMAN_REVIEW_REQUIRED |
| Funding | Existing official-source and owner/project-scoped grant tests included in local suite | Pending combined PR | Hosted citation/fidelity review not run | HOSTED_VERIFICATION_REQUIRED |
| Stripe | Test-mode gating and webhook regressions present in current tree | Pending combined PR | Checkout, lifecycle, webhook replay/failure acceptance needs authorized test credentials | OWNER_AUTHORIZATION_REQUIRED |
| LiveKit | Existing meeting/session unit and route checks included | Pending combined PR | Real authorized two-user media/reconnect test not run | OWNER_AUTHORIZATION_REQUIRED |
| Privacy | Export/deletion/isolation regressions in local suite | Pending combined PR | Hosted deletion, session revocation and Storage cleanup require isolated staging and two accounts | HOSTED_VERIFICATION_REQUIRED |
| UX | Build passes; #753 browser harness reliability fixes are included selectively | Pending combined PR | Full desktop/mobile keyboard/accessibility browser run blocked locally; CI is pending | ENVIRONMENT_FIX_REQUIRED |
| Operations | Release identity and production-config tests pass locally | Pending combined PR | Backup restore, alert delivery, monitoring and incident/rollback drill unverified | OWNER_AUTHORIZATION_REQUIRED |
| Legal and pilot | No participant or legal claims added; #753 pilot scorer excluded | Pending combined PR | Consent/retention review and independent pilot reviewers require human participation | HUMAN_REVIEW_REQUIRED |

### Functionality inventory and decisions

The integrated automated test/build suite covers auth and session boundaries, account-scoped data and exports/deletion, file/workspace persistence, project and collaboration RPC contracts, EYRA request handling, scholarly retrieval/ranking, scientific Data Lab calculations, official-source funding workflows, billing safeguards, meeting/session boundaries, route/build configuration, and accessibility-oriented interaction contracts. This is source-level/test coverage, not proof that every page/button/integration works against hosted services. The requested full hosted route-and-interaction inventory remains incomplete because no isolated staging or runnable local browser is available.

| Milestone | Decision | Evidence boundary |
| --- | --- | --- |
| Integrated local candidate | GO | Exact code commit and lockfile recorded above; full `npm run check` and dependency audit passed. |
| Exact-head CI | PENDING | Must be read after creating/updating the combined candidate PR. |
| Internal Alpha | NO-GO | No isolated hosted staging identity, exact candidate deployment identity, two-account hosted isolation, or human scientific review. |
| Closed Beta / Public Beta / Commercial Production | NO-GO | Hosted, operational, legal, research-provider and/or human evidence remains outstanding. |

### Consolidated owner actions

1. **Supabase:** provision or designate an isolated staging project for EYLOAI with no production data, and authorize its branch/database writes. This is necessary because the listed `main` branch is tied to production and `MIGRATIONS_FAILED`; a new project or paid capacity may incur cost. Afterward, verify the project ref is distinct from `kbzjngpzxpniaumlupaa`, reconstruct migration history, apply/replay on staging, verify migration ordering/RLS/RPC/Storage/Auth and perform two-account tests. No secrets need to be sent in chat.
2. **Auth setting:** decide whether to enable leaked-password protection for `kbzjngpzxpniaumlupaa` after reviewing user impact. This is a dashboard configuration change; no code or database write has been made.
3. **Billing and meetings:** provide the existing authorized Stripe test-mode and LiveKit staging configuration through the approved secret store, or designate isolated test projects. Tests will verify checkout/lifecycle/webhooks and two-user meeting authorization without live charges.
4. **Scientific and legal review:** assign two independent domain experts (identities supplied through the organization's review process, not this chat) for claim-level evaluations, and a responsible human reviewer for privacy/pilot consent and retention materials. No legal approval, reviewer identity, or participant result has been fabricated.


## Current-main evidence update (2026-12-03 18:50 UTC)

This addendum updates the repository/deployment snapshot after PR #757 was merged. Earlier entries above remain time-stamped evidence for the SHAs on which they were collected.

- Current `main`: `6dccab9e70602ac863e72a47159bb66b1c3e8d30` (merge of PR #757; integrated candidate commit `b45757ac03181a5a9544368e8e3b2fe0195d1cc1`).
- Exact-main GitHub Actions: Build [run 47176742698](https://github.com/panagiotagrosdouli/eyloai/actions/runs/47176742698), Product quality [run 47176742985](https://github.com/panagiotagrosdouli/eyloai/actions/runs/47176742985), and GitHub Pages deployment [run 47176742927](https://github.com/panagiotagrosdouli/eyloai/actions/runs/47176742927) completed successfully. These results establish those checks on the merge SHA only.
- Vercel status for the merge SHA is successful. Read-only inspection identified READY deployment `dpl_yjnVgU1qzZCwuQi1KEtkd4bBP4NT`, target `production`, source SHA `6dccab9e70602ac863e72a47159bb66b1c3e8d30`, alias `eyloai.vercel.app`. No deployment was initiated or changed during this update. A production deployment record does not establish isolated staging or hosted user acceptance.
- PR #757's recorded immutable Preview deployment and candidate checks were bound to candidate `b45757ac03181a5a9544368e8e3b2fe0195d1cc1`; its Preview had no Preview-targeted environment variables. Do not treat this as hosted backend acceptance for the production deployment.
- The latest recorded `release:readiness` result remains the NO-GO run on base `72f7c67834f5f30e0d25f551aa4ac4a9ab052566`, where all 15 domains were blocked. No readiness run on `6dccab9` was performed in this workspace. The merge and CI results do not resolve the stated external prerequisites: isolated healthy Supabase staging, hosted Auth/RLS/Storage and recovery evidence, live provider evaluation, and independent scientific/legal review. The release decision therefore remains NO-GO pending a fresh exact-head gate and those actual acceptance artifacts.
- Scope of this refresh: repository metadata, current-main workflow results, Vercel deployment metadata, and existing release evidence. Supabase project, branch, and migration metadata were inspected read-only. No database SQL or writes, billing changes, production-data reads, or secret-value access occurred.


### Supabase metadata refresh (2026-12-03 18:52 UTC)

- Supabase inventory lists project `eyloai` (`kbzjngpzxpniaumlupaa`) as `ACTIVE_HEALTHY`; its only listed branch is `main`, status `MIGRATIONS_FAILED`, and both `project_ref` and `parent_project_ref` equal `kbzjngpzxpniaumlupaa`. No separate staging branch is listed.
- The read-only migration inventory returned 25 applied entries. The branch still reports `MIGRATIONS_FAILED`; the migration list is not proof of candidate-aligned schema or hosted acceptance. No SQL query, migration, write, branch creation, or production-data read was performed.

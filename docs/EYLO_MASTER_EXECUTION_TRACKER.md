## Continuation — merge reconciliation and staging/public acceptance tools (2026-12-15)

- Latest code checkpoint `26b76527b9617e9e21fc62b2d83f4cf1483fe6ca`. Owner-authorized merges since the earlier reconciliation: #941 (all 77 source inventory, merge 8a07aba21a2e2b9e57ac7a30d128e08ab5c81969), #1009 (EYRA approved write receipts, merge d0747e2ea07efd1ae01eca5ce15cbb174fa6f4ac), #320 (meeting harness documentation, merge 4c089c167a674d6bf399110c1239059af603cb88), #319 (superseded meeting harness history, merge eb0224a0b2b9141a7e0493ea0d0e9a5c4cb7a3c8), #443 (read-only staging schema visibility probe, merge d455ed01c3c71d52628f8069c71be3027940830d), #429 (public route smoke, merge 26b76527b9617e9e21fc62b2d83f4cf1483fe6ca). No schema applied or paid service activated.
- #941 exact-head Build 49517563582, Quality Gate 49517563605 and Product Quality 49517563467 all passed. Independent recursive tree inspection confirms 77 unique mapped products, 19 public and 66 private routes, no missing mapped source/test files and 32 auxiliary route classifications. Inventory is not functional acceptance.
- #1009 exact-head Build 49517516118, Quality Gate 49517516153, Product Quality 49517516122 and disposable PostgreSQL 49517516114 all passed. Signed exact-field approvals have owner/field receipt verification; duplicate detection across different approvals is not atomic; ambiguous writes still require review. No hosted acceptance.
- #943 previous browser run 49517528530 failed because old project fixtures used updated_at rather than canonical updated_date. Corrected review/workplan fixtures, added owner/version predicate checks and version advancement, new head c1bc01606e193c139473bb083669d76477812dbb. New Product Quality 49518929129 running; other gates queued. #940 prior browser run 49517546852 failed after manual course creation because mock receipt omitted title; SQL create_learning_course actually returns title. Updated fixture only, new head 75deb43a25f43f3b604dbc0bf00a7fd4466a2821, fresh Product Quality 49519374872 running. Both remain open pending validation. Do not waive failed assertions.
- #443 exact source head 83b2816bf9fec820b490ce9dfe7ceb4353181664: 5/5 native Node v22.16.0 tests passed with exact local blob hashes b79d0d900659634b3213cf8f3afa49c5933156ae and beb9a97a777206fddec5b9e4c92fc0a2a92ba6b7. New opt-in npm run db:verify-staging-schema issues bounded HEAD requests for 11 contracts, rejects redirects and contradictory status, and explicitly does not certify RLS. No hosted probes run. Owner-confirmed isolated staging and correct credentials remain required; environment assertions alone do not prove tenant ownership or token privilege.
- #429 exact source head 39a52441eb5bb19543aa874948118cbfd9bf87af: actual local HTTP fixture test passed (1/1, including all 14 added paths and missing-route rejection; both file hashes 0a3dae913c22b33a407ffd5cc4ed6e9251828dbd and 7daed5dbd56a2435f1e5a4b624ff85af140654f5 matched GitHub). Smoke now covers all 19 public route patterns, with a concrete /company/what-we-do sample. Current stronger contact receipt/timeout and stale researcher drawer protection retained. No actual hosted smoke or contact provider action. Full CI for #443/#429 queued/running.
- Remaining open feature/dependency PRs at checkpoint: 48. #898 has 86 changed paths, 23 divergent overlapping paths; #814 has 26 changed paths, 9 overlaps. Do not blindly merge historic bundles. Next check #943/#940 exact-head results, then reconcile narrow slices from #898 and #814. #894 requires coordinated schema/frontend compatibility and staging. Native meeting two-account/media verification remains BLOCKED.
- Automatic deployment is not confirmed: earlier GitHub Pages run 49517335548 failed at configure-pages with 404 (site not enabled/configured or not accessible); Vercel combined status on 4314f8e indicated build-rate-limit. No paid upgrade, production database write or manual deployment. Full repository clone still unavailable locally; exact-file tests and GitHub CI only. Overall production readiness NO-GO; human relevance grading and real two-account staging remain unverified.

### Historical #895 reconciliation (2026-12-15)

The original Discovery project owner binding was incorporated via #896. Current DiscoveryResults validates the initiating account, owner-scoped lookups/create/update, exact receipts, partial link outcomes and suppresses stale account state; current research-gap-literature-save passes expectedOwnerId through lookup/create/update/race handling and preserves additional scholarly provenance. Existing regression tests retain session-switch, per-owner links and partial outcomes. Retain current source/tests and tracker, including later receipt protections. Original branch head `1210a20448ead2bdf1ddfc6d06a087e3d21b56cf`; source inspected on `6c4854cf47fd83bcb50dd883729e0c22570a3ff4`. This conflict resolution preserves current main and records historical integration; documentation only, no new functional acceptance or hosted two-account claim. No migration or paid service change.

### Historical #893 reconciliation (2026-12-15)

The original project receipt validation was incorporated via #896. Current atomic-rpc-receipts retains canonical JSON comparison, exact owner/project/title/goal/analysis, bounded unique paper IDs, matching embedded snapshots, and the original corruption and reordering regression cases. Current matchesJson is additionally exported. Retain current source and tests. Original branch head `72a08733bee388fed84f19c2bd118359405a8c2a`; source inspected on `6c4854cf47fd83bcb50dd883729e0c22570a3ff4`. This conflict resolution preserves current main and records historical integration; documentation only, no new functional acceptance or hosted two-account claim. No migration or paid service change.

### Historical #892 reconciliation (2026-12-15)

The original account-scoped cancellation and disabled-consent category protections were incorporated via #896. Current EyraMemoryManager instead uses createEyraMemoryForOwner, expectedUserId, AbortSignal.any with 15-second deadline, cancellation on unmount, and validated owner-scoped transport for read, consent, save and remove. The current UI boundary tests verify this stronger transport. Retain the current implementation rather than reintroducing direct client.from/rpc calls. Original branch head `ef43e6dc277a550bedebb7b43b57cd610ad3af5b`; source inspected on `6c4854cf47fd83bcb50dd883729e0c22570a3ff4`. This conflict resolution preserves current main and records historical integration; documentation only, no new functional acceptance or hosted two-account claim. No migration or paid service change.

### Historical #868 reconciliation (2026-12-15)

The November/December documentation and landing regression PR #868 is superseded by current main. Its two-animation-frame viewport-settle wait, strict root-width check, and overflow-element diagnostics are present in current `tests/e2e-company-landing.mjs`; current main intentionally has later appearance-onboarding assertions. Preserve the current source and both current trackers, not the older snapshots. The original source/historical evidence remains accessible at `a7e8e714071398a157f2d85febbb495bc6e627a8` (including #862 exact-head/merge checks and #865 logistic-regression checkpoint `694b8bd229d2c9073fc69bd2015fc690ace7fda1`). The 2026-12-06 reported 1,968 local tests and historical CI are not newly executed here. The current #1016 Product Quality run 49516222703 passed its landing browser fixture. This reconciliation changes documentation only; no new functional or hosted acceptance claim.

## Continuation — owner-authorized merge and branch reconciliation (2026-12-15)

- The owner explicitly authorized GitHub merges. At the start of this continuation, `main` was `5c9543f24cb55a3f6354aef240d4e64067e7441e` with #1016 already merged by an external action. Merged #1014 exact head `91b786d6872deb9da5e198938b36b1be753d5cd6` as `5b516618bbb0c45036825886f27f91af9e9aae29`, then #1015 exact head `bfdba2fc54fc01f3c1342e457ad6181bccee6e5d` as `430a050901d70473949840cbfcae531411aa3654`. No schema or billing changes and no explicit deployment. The main integration automatically triggers CI and configured deployment workflows; no production readiness claim.
- #1016 exact source head `c0a182ec4a806a0354ffe647d1a90cc817f4a756`: Build 49516222769, EYLO Quality Gate 49516222384 and Product Quality 49516222703 all passed. In particular the previously failing catalog/authentication browser step passed, plus Library, Learning, remaining22, landing and gateway fixtures. #1015 disposable PostgreSQL preflight 49515550446 passed. This is not real hosted two-account acceptance. Final combined main checks 49517335513, 49517335409, 49517335535 and Pages 49517335548 were pending at inspection.
- Four previously stale existing PRs were reconciled without force push. Recursive Git tree comparison against each true merge base proved no overlap in changed blob paths; each new merge commit retains the branch head and main as parents. No new implementation claim or prior failing CI treated as passed. New exact heads: #1009 `50edd8c97f5a99a618a4166dd17fedea039733b4` (EYRA approved writes); #943 `f2dd35fd9277359647050adbde2d681081400a54` (workspace persistence); #940 `147dc1f162927ebe73a0378688a49a8a2fa6468b` (learning); #941 `348b477ad05d9df3d3dd46a6dc8babd969e25ef4` (source inventory). Fresh CI queued/running, not yet accepted. Next inspect exact-head CI and actual diffs before merge.
- #830 is reconciled as documentation-only: its prior tracker is superseded by this current main version; 128 of 140 nonblank old lines are present verbatim, the 12 absent lines are obsolete historical next steps/commit and verification references. The old exact source remains accessible at `664a8bef005808cbc7aadd550d3962db9de982e4`. No current tracker content removed.
- Older #892/#893/#895 are recorded as incorporated by #896 but their divergent historical branches still require individual reconciliation, not blanket merge. #898 has 86 changed files and merge conflicts. #894 removes a legacy onboarding RPC and needs isolated staging plus coordinated matching frontend/schema rollout; do not merge it into auto-deployed main without this compatibility gate. Dependency upgrades require fresh compatibility checks. Other older product and release candidates remain unresolved. Local Git access still fails DNS (git ls-remote exit 128). No human relevance labels, hosted acceptance or live latency improvements were fabricated. Overall release remains NO-GO.

## Continuation — scientific evaluation integrity (2026-12-15)

- Baseline inspected: `f0ce810c9f1231a9424750c7f4adecb8999b8c15` (merged #1013 independent reviewer workflow); 1,616 Git tree entries, 59 open PRs at the time of inspection. Existing #941 product inventory and #830 execution tracker were identified; no duplicate platform-wide audit PR was opened. This was a targeted source review, not a full fresh 77-product audit.
- Branch `fix/discovery-review-metadata-integrity-20261215`: **IMPLEMENTED, tests pending**. The independent reviewer comparison now rejects changed query/title/year/URL fields despite matching record IDs and snapshot hashes; reserved agreement identity and case-equivalent reviewer/adjudicator identities are rejected. Reordered authentic rows remain acceptable. Two synthetic regression tests added; no human judgments fabricated. The change does not authenticate reviewer identities and does not measure scientific relevance.
- Local repository clone failed with DNS resolution for github.com. GitHub API source access and draft PR are available; exact-head CI evidence must be collected before marking TESTED. Hosted staging, separate authorized test accounts, human judgments, real provider measurements and production readiness remain unverified in this session. The December 14 11.57 s latency/429/duplicate findings are not claimed resolved.
- Next: inspect exact-head CI; if green, run frozen human benchmark with genuine independent reviews; independently continue open #1009 (approved EYRA writes), #943 (workspace receipts), #940 (learning) and #941 (product inventory) from exact heads rather than duplicating their work. Do not merge or deploy to production automatically. No release GO claim.

### Exact-source verification and follow-through (2026-12-15)

| Candidate | Source commit | Native Node v22.16.0 focused tests | GitHub Build | EYLO Quality Gate | Product Quality |
| --- | --- | --- | --- | --- | --- |
| #1014 independent review metadata integrity | `d93250f5144129320d8ac211edf527eb2cd32375` | 6/6 passed | 49515261775 passed | 49515261896 passed | 49515261754 failed: catalog browser regression |
| #1015 coalesced subscriber cancellation | `bfdba2fc54fc01f3c1342e457ad6181bccee6e5d` | 11/11 passed | 49515551212 passed | 49515550182 passed | 49515550543 failed: same catalog browser regression |
| #1016 catalog E2E synchronization | `c0a182ec4a806a0354ffe647d1a90cc817f4a756` | Not run locally (full clone unavailable) | 49516222769 queued | 49516222384 queued | 49516222703 queued |

The two focused suites and all their imported local source modules were reconstructed in the isolated runtime, matched byte-for-byte Git blob SHA values, and executed natively: 17 passed, zero failed/skipped. #1014 focused artifacts: review source `99af6798ce455a24cab9bdfb0016e8f8529d478a`, tests `7e08296ec374ed3f804d9b57121be94ccfba797a`, metrics `226c57f19c1cd2a7795b494e7790bb11e35c1852`, record identity `8b1a4384dcc29d69011ddd18d0153c00e40bba47`. #1015 artifacts: server `2a3f2548998dda9efd8d8174844fa612b885b4ae`, tests `435d76dde3cc51469a8f2614f3c82a54856eeba6`, backoff `7a31838662a395a85742f64ee359a1e29a99994c`.

- #1014 and #1015 are **TESTED** at the focused-source level, not VERIFIED for the complete platform. #1015 also has disposable schema preflight 49515550446 in progress. Both Product Quality jobs and baseline main Product Quality 49514900717 failed at the same browser assertion: `tests/e2e-auth.mjs:339`, catalog metadata count 1 instead of 0. Review of the UI showed it hides the list while catalogLoading; list detachment alone is not a deletion receipt. #1016 changes only the test to wait for the existing verified success status and refresh, retains cloud assertions, and adds a fingerprint assertion before bulk deletion. It is IMPLEMENTED, pending CI.
- Branches: `fix/discovery-review-metadata-integrity-20261215`, `fix/discovery-coalesced-waiter-abort-20261215`, `test/data-catalog-confirmed-deletion-20261215`. All three PRs remain draft against main. No merge or explicit deployment was performed.
- Next exact task: inspect #1016 Product Quality run 49516222703; if a further regression occurs, inspect its failure, fix and revalidate. After successful browser regression verification, reconcile these distinct branches in an integration candidate only if authorized, preserving no automatic main merge. Continue the existing #1009, #943, #940 and #941 work from exact heads. Human review, isolated hosted staging, live benchmark, production readiness and full product acceptance remain unverified.

## Current continuation — Phase 7 evidence refresh (2026-12-09)

- **Current `main` after PR #896:** `1aa51a7c74f340cd160d555c57d4ea38fcc93d1d`. The bounded source audit below compares the reviewed PR set against its prior baseline `f77b7926bcfc92d7c0dc6a1bdfcb309d50cb7755`; it does not claim a fresh audit of all 77 products or advance product acceptance status.
- **PR #896 merged:** frozen candidate `8750a2aeb353f0cba6cc7439fde999bf1110bfbd`, merged as `1aa51a7c74f340cd160d555c57d4ea38fcc93d1d`. Candidate Build `48161978401`, Quality Gate `48161978290`, Product Quality `48161978279` passed. Post-merge Build `48282586902`, Quality Gate `48282586939`, Product Quality `48282586893`, and GitHub Pages deploy `48282586946` all passed. Vercel failed on `build-rate-limit`; there is no deployment record for the merge SHA. The branch has 11 changed files, 2,013 locally reported tests, and synthetic browser fixtures; this is not hosted two-account acceptance. The candidate combines reviewed #892 (`ef43e6dc277a550bedebb7b43b57cd610ad3af5b`), #893 (`72a08733bee388fed84f19c2bd118359405a8c2a`) and #895 (`1210a20448ead2bdf1ddfc6d06a087e3d21b56cf`) changes plus institution-source provenance and browser tests. It contains no migration. Rollback is redeploying the last known-good frontend or reverting the integration commit; never restore an unbound onboarding RPC. #892 and #893 remain open pending hosted Preview and two-account acceptance; #895 remains open.
- **PR #894 release engineering:** exact head `df064e37eb77a04a8fd21a446b5fbcf0c6f3695f`; Build, Quality Gate, Product Quality, disposable Supabase/PostgreSQL preflight all passed (runs `48154512529`, `48154512546`, `48154512442`, `48154512743`). GitHub Vercel status says `success`, but its target deployment `dpl_7zAbVo42WdgWxT6SGyviXtCt3sdF` identifies the exact SHA and branch and is **CANCELED** (`readyState=CANCELED`, ignored-build-step); this is not a usable Preview and proves no deploy. The PR adds `public.save_onboarding_life_goal(uuid,text,text)`, removes the old two-argument function and leaves the old/new client-schema cross-pairs fail-safe.
- **Staging identity and capacity:** read-only Supabase project listing returned only live EYLO `kbzjngpzxpniaumlupaa` (`ACTIVE_HEALTHY`) and unrelated `job` project `eqgukmgmmbpxjstleipe` (`INACTIVE`). Neither is staging. Organization plan is Free. Read-only branch inventory also shows a development branch named `main` attached to the live EYLO ref in `MIGRATIONS_FAILED`; it is not isolated staging and must not be used. Do not link, migrate, or run acceptance against the live project, that branch, or the unrelated inactive project. Owner must decide whether to provision/identify a distinct isolated staging project, provide its project ref, and confirm the independent project identity; no plan upgrade or billing change is authorized. Free alternative: local Supabase CLI + Docker; the disposable acceptance is already green, but local testing does not prove hosted history, Auth, Preview, or two-account behavior.
- **Migration plan:** `npm run db:review-plan` on this checkout reports 46 selected, 6 excluded, 0 plan issues, `remote_application_authorized=false`, `remote_history_verified=false`, and four history risks: duplicate legacy version `20260803` (core + monitoring), legacy timestamps for both `20260803` files and `20261110_native_video_meetings`. The six exclusions and reasons remain in the command output. Do not replay all SQL blindly. No hosted history was inspected because a verified staging target is absent; no migration was applied.

### #894 coordinated staging rollout — owner-authorized only

1. Provision/identify an isolated staging Supabase project and verify its ref in the Dashboard and connector. It must not be live EYLO or the unrelated inactive project. Store the database URL in a protected shell secret, never in the repo or terminal output. Confirm project health and that staging can be reset/recovered.
2. Before any schema write, export the staging schema and custom roles with the Supabase CLI after linking only the verified staging project (`supabase db dump -f "$BACKUP_DIR/schema.sql"` and `supabase db dump --role-only -f "$BACKUP_DIR/roles.sql"`). If staging contains user/test data worth retaining, export only the approved synthetic fixture data separately (`supabase db dump --data-only -f "$BACKUP_DIR/data.sql"`) and verify a restore rehearsal. Confirm the platform backup/restore point and record its timestamp. Do not copy production data into staging.
3. Link the CLI only after independently verifying the staging ref. Run `supabase migration list --linked`, the repository reconciliation manifest, and `npm run db:review-plan`; compare remote versions and fingerprints with the local manifest. Stop if the legacy duplicate versions, `20261110_native_video_meetings`, any content divergence, or unexplained remote-only/local-only migration remains unresolved.
4. Verify the pre-migration function contract read-only: `public.save_onboarding_life_goal(text,text)` exists, and record its identity arguments and execute grants. Confirm the account fixture is synthetic and there is no production data.
5. After written owner authorization for this exact staging ref and migration, run `supabase db push --dry-run`. Continue only if it lists exactly `20261208110000_onboarding_goal_owner_binding.sql` and no other migration or extension/cron/secret side effect. Otherwise stop and reconcile history; never use `--include-all` as a shortcut. Then apply with `supabase db push` and record the applied version. This gate keeps the reviewed migration singular; the current unverified remote migration history is a stop condition.
6. Verify `to_regprocedure('public.save_onboarding_life_goal(uuid,text,text)')` is present and `to_regprocedure('public.save_onboarding_life_goal(text,text)')` is absent. Inspect `proargnames`, `prosecdef`, `pg_get_functiondef`, and `has_function_privilege`: authenticated execute must be true and anon/public execute false. The function must derive owner from `auth.uid()` and reject a mismatched `p_expected_owner_id` with `42501` before writing.
7. Deploy the frontend artifact built from the reviewed #894 head `df064e37eb77a04a8fd21a446b5fbcf0c6f3695f` only after the staging database contract passes. The PR's Vercel check is a canceled ignored-build-step, so first obtain a READY deployment whose Git metadata identifies this exact SHA; do not infer Preview from the green status context.
8. With two separate authorized disposable accounts, verify: matching expected-owner write succeeds; same-owner retry returns the same goal row; cross-owner expected ID fails `42501` and leaves no row; anon execution is denied; owner A cannot read/update/delete owner B's row. Run both intentionally incompatible pairs: new frontend against old schema and old frontend against new schema must fail safely with no inserted goal. Save sanitized run IDs, exact source SHA, staging ref, deployment ID and outcome.
9. Verify the matching frontend under both accounts, sign out/in and reload to confirm persistence and private UI reset. Record partial failures as failures; do not mark hosted acceptance complete from local fixtures.

The rollout has no zero-interruption compatibility window for onboarding-goal saves: both mixed client/schema pairs intentionally fail closed. Schedule a short, owner-approved change window, communicate that onboarding-goal persistence can fail while old clients remain cached, apply the schema then promote the matching frontend immediately, and verify/reload clients. If validation fails, stop promotion and restore the staging snapshot with its matching prior frontend or fix forward with the owner-bound signature. Never recreate the unbound legacy RPC as rollback. No hosted migration or deployment is authorized by this package.

### Cumulative open-PR audit reconciliation

| Current GitHub open-PR class (56 PRs) | Count | Treatment |
|---|---:|---|
| Fully source-reviewed at the current recorded exact head | 22 | Individually identified in the product matrix; #898 is re-reviewed at exact head `88b935c38d074fde73d203c414bd801100a53bd2`. |
| Partially reviewed at exact recorded heads | 6 | #814, #660, #209, #199, #197, #117. |
| Previously reviewed but requiring revalidation | 0 | All identified current open heads match their recorded review SHA. |
| No individually attributable source review (functional PRs) | 27 | Exact PR numbers and current head SHAs are retained in the product-matrix manifest. |
| Documentation-only audit package, not included in functional source-review count | 1 | Draft PR #902 updates these canonical records and remains for owner review. |
| Superseded (overlapping disposition) | 2 | #868 and #830: implementation/documentation is replaced by current main. |
| Already incorporated in merged #896 (overlapping disposition) | 3 | #892, #893 and #895 changes are integrated in main; keep the source PRs open until owner closure after hosted acceptance. |
| Incorporated in candidate #898, not main (closed/merged disposition) | 1 | #901’s stale-operation cleanup fix is included in #898 head `88b935c…`; #901 is closed as merged to the feature branch, not main. |

The open-PR arithmetic is 22 + 6 + 27 + 1 documentation-only = 56. The 22 fully reviewed current open PRs are #892, #893, #895, #894, #868, #830, #785, #784, #783, #782, #781, #780, #490, #528, #597, #621, #384, #898, #323, #324, #320 and #319. Their exact reviewed SHAs and individual assessments are listed in the product-matrix manifest. Cumulative full-review history has 24 unique PRs: those 22 plus merged #896 and #901, which is now incorporated into open candidate #898 but not into main.

Phase 7 recorded 55 open PRs (22 full, 6 partial, 27 without attributable review). #901 then opened as a stacked fix and was merged into #898’s feature branch; #902 is the one additional open docs-only PR. The seven PRs claimed in the earlier “20/54” report have no retained PR numbers or reviewed SHAs; they remain historical and non-additive, so they are neither counted nor subtracted. This reconciles the previous 20/54, 13/55 and 22/55 reports without discarding identified evidence or double-counting.

### Seven-PR backlog cleanup review

| PR | Exact reviewed source SHA | Equivalent current-main evidence | Remaining unique implementation | Owner closure recommendation |
|---|---|---|---|---|
| #868 | `a7e8e714071398a157f2d85febbb495bc6e627a8` | `tests/e2e-company-landing.mjs`; this PR changes only that browser check and tracker notes. | None; its resize/overflow browser instrumentation is already represented. | Close as superseded after owner review. |
| #830 | `664a8bef005808cbc7aadd550d3962db9de982e4` | Current `docs/EYLO_MASTER_EXECUTION_TRACKER.md` and `docs/integration/product-matrix.json`. | None; the short initial tracker has been replaced by canonical, later execution history. | Close as superseded after owner review. |
| #490 | `ef6ea666ad13620ced81c60a14597744d9b71689` | `src/lib/full-platform-readiness.mjs`, `src/lib/route-source-inventory.mjs`, `scripts/check-full-platform-readiness.mjs`, and their tests; current command is `npm run release:full-platform`. | No unique functional implementation; old release evidence is superseded by current fail-closed reports. | Close as represented after owner review. |
| #528 | `d971c6cb4a11e2f2194029274a11c43b6fb7ad1e` | `src/pages/TaskAutomations.jsx`, `src/lib/auth/authRequestDeadline.mjs`, `src/lib/eyra-provider-recovery.mjs`, `src/lib/monitoring-records.mjs`, `src/lib/workspace-export.mjs` and corresponding tests. | None found in the PR’s functional scope. | Close as represented after owner review. |
| #597 | `d02c4f268011c5d47a957bad16b34997e57d7b92` | `scripts/files-hosted-ab-core.mjs`, `scripts/files-hosted-ab.mjs`, `tests/files-hosted-ab.test.mjs`, and `src/lib/deployment-probe.mjs`. | No unique runner code; hosted two-account execution is still required and is not proven by fixtures. | Close as represented after owner review; preserve the guarded runner on main. |
| #621 | `a4e8173988bdd493fef20e1355abf245082966d5` | `src/lib/grant-proposal-workflow.mjs`, `src/components/projects/ResearchProposalBuilder.jsx`, and `tests/grant-proposal-workflow.test.mjs`. | None found; hosted grant-provider and persistence acceptance remains separate. | Close as represented after owner review. |
| #384 | `033675836ced7a5eb9d1fb86827359c1fe976996` | `scripts/stamp-release.mjs`, `src/lib/deployment-probe.mjs`, fail-closed capability/readiness modules, and release identity tests. | No unique safe implementation; hosted billing remains disabled pending staging. | Conditionally close after owner accepts the evolved staging-gated replacement. |

Source evidence: each SHA above is the recorded PR head in the product matrix; PR-to-main file comparisons were made against main `20bdca0d57eb4a27d4ac6bbc8de36def76bce87a`. The current main checkout contains the named equivalent files. No listed backlog PR was closed.

### Execution record — PHASE7-2026-12-09

| Area | Verified result | Remaining acceptance |
|---|---|---|
| Main | `1aa51a7c74f340cd160d555c57d4ea38fcc93d1d` | PR #896 merged; post-merge Build, Quality Gate, Product Quality and GitHub Pages passed. Vercel deployment did not occur. |
| PR #896 | Merged at `1aa51a7c74f340cd160d555c57d4ea38fcc93d1d`; post-merge Build, Quality Gate, Product Quality and GitHub Pages pass | Vercel READY Preview and authorized hosted two-account acceptance remain outstanding. |
| PR #894 | Exact-head Build, Quality Gate, Product Quality and disposable DB acceptance pass | Isolated staging ref/history, backup/recovery rehearsal, source-matched READY Preview, hosted two-account acceptance and owner authorization. |
| Open-PR audit | Current: 22 full, 6 partial, 27 without attributable evidence among 55 open. Prior 57-PR snapshot had 23 full including #896, now merged; #897 docs-only is also merged. | Reconcile seven historical PR identities/SHAs before treating the prior 20/54 report as complete. |
| Product matrix | 77 products remain Partially implemented; add only bounded candidate evidence | No product status advancement or 77-product functional audit. |

Last updated: 2026-12-09 (Europe/Athens). PR #896 was merged with owner authorization. No hosted migration or production database write was executed. GitHub Pages deployment succeeded; Vercel produced no deployment for the merge SHA. No PR closure was authorized.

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


### First backlog cleanup package — exact source-to-main reconciliation (2026-12-08)

| PR | Exact source SHA | Equivalent implementation on current main | Remaining unique changes | Recommendation (owner decides) |
|---|---|---|---|---|
| #868 | `a7e8e714071398a157f2d85febbb495bc6e627a8` | Responsive overflow browser assertion and animation-frame settling are in `tests/e2e-company-landing.mjs` (root-width assertion plus post-resize frames and diagnostic geometry). | No unique functional change. Tracker handover text is superseded by this canonical tracker. | Close as superseded after owner review. |
| #830 | `664a8bef005808cbc7aadd550d3962db9de982e4` | Its master execution tracker is now in main as `docs/EYLO_MASTER_EXECUTION_TRACKER.md`; canonical product evidence is in `docs/integration/product-matrix.json`. | No unique functional change. | Close as superseded after owner review. |
| #490 | `ef6ea666ad13620ced81c60a14597744d9b71689` | `scripts/check-full-platform-readiness.mjs`, `src/lib/full-platform-readiness.mjs`, `src/lib/route-source-inventory.mjs`, `tests/full-platform-readiness.test.mjs` and the product matrix provide the fail-closed gate on main. | No unique functional change identified; main uses `release:full-platform` rather than the old `release:full-readiness` alias. | Close as superseded after owner confirms current gate is the intended replacement. |
| #528 | `d971c6cb4a11e2f2194029274a11c43b6fb7ad1e` | Main has `src/pages/TaskAutomations.jsx`, `src/lib/auth/authRequestDeadline.mjs`, `src/lib/eyra-provider-recovery.mjs`, `src/lib/monitoring-records.mjs`, `src/lib/workspace-export.mjs` and their focused tests. | None found in the PR's described scope; recurring automation remains intentionally absent. | Close as represented by newer main implementations after owner review. |
| #597 | `d02c4f268011c5d47a957bad16b34997e57d7b92` | Main has `scripts/files-hosted-ab.mjs`, `scripts/files-hosted-ab-core.mjs`, `tests/files-hosted-ab.test.mjs`, `src/lib/deployment-probe.mjs`, `scripts/smoke-public.mjs` and corresponding probe tests. Current automated tests remain fixture-backed; no hosted acceptance is claimed. | No unique source behavior found. Historical hosted status prose is stale and does not establish current staging. | Close as represented by main; do not treat it as hosted acceptance evidence. |
| #621 | `a4e8173988bdd493fef20e1355abf245082966d5` | Main has `src/lib/grant-proposal-workflow.mjs`, `src/pages/ProjectDetail.jsx`, `tests/grant-proposal-workflow.test.mjs`, with integration history `19e890369`, `c5aa392c7`, `2ec1b446f`. | No unique grant-workflow behavior identified in the reviewed summary/source inventory. | Close as integrated/evolved after owner confirms the current implementation. |
| #384 | `033675836ced7a5eb9d1fb86827359c1fe976996` | Main stamps exact SHA (`scripts/stamp-release.mjs`), checks it in `scripts/smoke-public.mjs`, reports server identity (`server/deployment-status.js`) and gates `src/lib/capabilities.js`/`api/billing.js`. Current Stripe test-mode contract uses `EYLO_BILLING_TEST_ENABLED` plus staging identity checks; scheduled monitoring/analytics remain off until configured/accepted. | No unique functional behavior found that is safe to enable now. Env name differs; retain explicit owner review of current disabled Stripe test-mode path before closing. | Close as superseded only after owner accepts the fail-closed replacements and that test-mode checkout remains disabled pending staging; otherwise keep open for a narrowly scoped replacement. |

Evidence method: fetched PR metadata and exact heads, compared the requested source changes with the prior main baseline `f77b7926bcfc92d7c0dc6a1bdfcb309d50cb7755`, and checked implementation/test paths. PR #896 is now merged and post-merge CI passed. Closure recommendations remain conditional: #892/#893/#895 stay open until the matching Preview and hosted two-account acceptance are complete. No source PR is closed.

### Functional workflow review — Discovery → Library → Projects → EYRA

Current code supports provider-linked scholarly retrieval (`src/lib/eyra-api.js` and Discovery), safe source links in `src/components/discovery/SourceRecordDetails`, persistence through canonical `saveScholarlyPaper`, owner-scoped Library reads/links (`src/lib/library-view.mjs`, `src/pages/Library.jsx`), project creation and project context in `src/pages/ProjectDetail.jsx`. Research Gap Finder restores saved Library evidence and project context on reload. Current authenticated browser flows in `tests/e2e-auth.mjs` use isolated PostgREST/provider-shaped fixtures and explicitly do not claim live provider or production RLS acceptance. The current-main Discovery component does not pin the initiating account through an auth-switch race; the reviewed #895 implementation is already included in frozen #896, so this is resolved only after owner-approved integration of that candidate.

Confirmed Discovery duplicate-creation defects are addressed in the updated draft PR #898, separate from merged #896: (1) a synchronous `useRef` lock blocks same-turn duplicate submission; (2) a stable owner/query operation UUID is retained in `sessionStorage` to replay a create after an uncertain response within that retained browser session; the server/client entity layer only accepts the replay when the authenticated owner and canonicalized project payload match; (3) project retry lookup precedes the free-plan count, allowing a lost successful response to recover; and (4) Discovery pins the initiating account for project/evidence reads and writes and suppresses context if the account changes before completion. Focused regressions and synthetic browser double-click coverage are included. Provider reachability, hosted two-account RLS, recovery of an uncertain in-flight create after browser session storage is lost, and a usable source-matched Preview remain open acceptance limits. Saved Library/project records themselves remain owner-scoped in the backend and are reloaded on later sign-in. Synthetic fixtures are not hosted acceptance.

### Infrastructure blocker owner actions

- **Supabase staging:** no distinct staging project is connected; current organization is Free. Configure/identify a separate isolated project and provide its ref. Local Supabase + Docker is a free engineering alternative, but cannot verify hosted migration history, Auth or two-account RLS. Engineering can continue with local disposable DB and code review.
- **Migration history:** duplicate legacy `20260803` versions and legacy timestamp `20261110_native_video_meetings` create reconciliation risk. Owner must authorize verified staging access; engineering can prepare fingerprints and a dry-run without hosted apply. Do not use production or the unrelated inactive project.
- **Vercel Preview:** Read-only listing identifies project `prj_yiujFufSKIRnlmZUr9WG7jgf7qKL` under account/team `team_IUkyJtLhpTRBaUikmCSYHBDn`, with `eyloai.vercel.app`; its latest deployment is CANCELED. #896 Vercel failed on rate limit; #894's green Git status points to an exact-SHA deployment record that is canceled, so neither is a usable Preview. Owner should ensure project/repository integration and obtain a READY deployment with exact SHA. A free deployment quota may suffice after limits reset; no upgrade assumed. Engineering can continue GitHub CI and local preview.
- **Auth/email:** hosted auth confirmation, password reset and email delivery are unverified. Configure the staging Supabase Auth URL/redirect allow-list and a verified sender/provider plus recipient; prove delivery in staging. Local tests can continue without hosted email.
- **OpenAI:** server-side `OPENAI_API_KEY` and allowed model (`OPENAI_MODEL`) are prerequisites for real AI acceptance. Owner configures a restricted staging key and budget/usage cap; deterministic fixtures/local code tests are the free alternative, but do not prove hosted AI.
- **Stripe:** billing is deliberately disabled until test-mode secrets, test webhook, reviewed staging identity/ref and HTTPS Preview origin are configured. Owner configures only Stripe test-mode credentials and webhook on isolated staging and authorizes checkout acceptance; no paid alternative is needed for test mode. Engineering can test fail-closed behavior and unit/API contracts independently.
- **Contact email:** configure `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, verified `RESEND_FROM_EMAIL`; keep `CONTACT_PUBLIC_ENABLED=0` until delivery is verified. Free/local fixture tests do not prove delivery.

## Phase 6 task completion status

- #896 was merged at `1aa51a7c74f340cd160d555c57d4ea38fcc93d1d`; the frozen source head was not altered. Post-merge Build, Quality Gate, Product Quality and GitHub Pages passed; Vercel has no deployment for the merge SHA.
- #894 remains unexecuted against hosted staging; runbook is prepared and no migration/deploy was performed.
- Canonical audit and matrix refresh are proposed through docs-only PR #897, based on main; merge remains owner-controlled.
- The first seven-PR closure package is decision-ready; no PR was closed.
- Prior PR #898 head `12845c61c8420368f5de0e9bb7a70f8ecdacd7b2` had passing checks, but the branch was rebuilt after #896 merged. Its current SHA and fresh runs are recorded in the source-review section below; old exact-head checks do not transfer to the new SHA.
- Release readiness remains NO-GO while isolated hosted acceptance and exact-SHA Preview remain unresolved.

### PR #898 source review and revalidation

- PR #898 advanced from previously reviewed head `8c43501b8b5605b9b5fee047921cef8f1c0b47d4` to exact head `03ed1a18e97efcb1ac7910abdcf6dbdc02ba64dc`. Its seven-path source diff remains Discovery, entity service, replay/lock helpers and regression tests; #896 owner-binding changes remain intact. Main since the source baseline changed only the canonical tracker and matrix.
- The correction covers same-turn in-flight locking and exact owner + canonical payload replay before plan-limit counting. Pending operation IDs persist in localStorage across browser-session restarts; the key is owner-scoped and stores a SHA-256 query digest rather than raw research text. Confirmed completion clears the ID. Discovery project/evidence mutations remain pinned to the initiating owner.
- Exact-head Build `48303839955`, Quality Gate `48303839921`, Product Quality `48303839936`, and disposable Supabase/PostgreSQL `48303839977` all PASS. Browser tests use synthetic fixtures; an added focused Node test simulates a new browser session over durable storage and passes 5/5 with the local suite. This simulation is not hosted two-account or real-browser restart acceptance.
- Local `npm run check` passes with 2,018 tests, imports, both typechecks, lint, production build and chunk budget; `git diff --check` passes. `npm run db:review-plan` reports 46 selected, 6 excluded, 0 plan issues, and 4 migration-history risks. `npm run release:readiness` and `npm run release:full-platform` remain NO-GO.
- Vercel status for this exact SHA is FAILURE (`build-rate-limit`); source-filtered deployment records: zero. Isolated staging, READY Preview and hosted two-account acceptance remain outstanding. No hosted migration, deployment or production database write occurred.


## Phase 7 PR source review batch — 2026-12-09

The eight requested PRs were individually fetched from GitHub at the recorded head SHAs, changed paths were listed, and unique source changes were compared with `main` at `f77b7926bcfc92d7c0dc6a1bdfcb309d50cb7755`. This is a bounded source reconciliation, not hosted acceptance.

| PR | Exact reviewed head | Main equivalence / remaining unique change | Classification | Closure recommendation |
|---|---|---|---|---|
| #323 | `8d73f60bffe2840f9f8a0e398f51624d61001260` | `src/lib/config/env.js` and `api/supabase-config.mjs` enforce the production tenant boundary; main adds additional Vercel environment checks. Both changed tests exist. | Fully reviewed; represented | Close as represented after owner confirms tenant IDs/config remain correct. |
| #324 | `b4b89613da6db56060b52e9f3920860d9e9509f2` | `src/lib/auth/safeRedirect.ts` contains the allow-listed private routes; `AppLayout` uses safe redirects and `tests/auth-security.test.mjs` covers routes. | Fully reviewed; represented | Close as represented after owner review. |
| #199 | `505d017dd8cea8a4b19a334f24351cff6e9c6515` | Broad accumulated branch touches ~100 paths. Current main has substantial API, discovery, EYRA, monitoring, auth and test coverage; the PR's added `scripts/audit-rls-two-users.mjs`, discovery evaluation and deployment checks are not wholly represented as a single equivalent acceptance package. | Partially reviewed; mostly superseded, residual verification scripts | Keep open or split/rebase the specific reusable checks; do not close based on file overlap. |
| #209 | `dcd5c08cf03f8828ef53f38ba3585c64711a3eee` | Current main has the separate hardened account-deletion lifecycle (`server/account-deletion.js`, `tests/account-deletion-api.test.mjs`, `20261114063216_account_deletion_lifecycle.sql`), but not this PR's request-intake endpoints/policy/migration (`api/account-deletion-request.js`, `api/account-deletion-preflight.js`, `20261107000000_account_deletion_request_intake.sql`). Intake is distinct from executing account deletion. | Partially reviewed; unique request-intake scope remains | Keep open for security/privacy owner decision and contract review; do not treat as integrated. |
| #117 | `ed3370063bfc40d0e7cf151cfe673aadefcf93bd` | Main has admin/session authorization primitives but no `src/pages/OwnerConsole.jsx`, `api/owner-status.js`, or `20261016000100_platform_owners.sql`; these owner-console additions remain unique and affect privileged access. | Partially reviewed; unique privileged feature remains | Keep open for explicit owner/security review and migration acceptance. |
| #320 | `74d7154ade466b91301c48318589d49103548699` | `src/lib/meetings-e2e-target.mjs`, `tests/e2e-native-meetings.mjs`, and `tests/meetings-e2e-target.test.mjs` exist on main; the host/ref guards and opt-in acceptance approach are represented. | Fully reviewed; represented | Close as represented after confirming main's current test still matches staging target policy. |
| #319 | `2c219d179f1ae617d957654f669ecec34cb70d46` | Native-meeting E2E files and runbook exist on main; #320 is the later guarded/mergeable restoration and supersedes this earlier branch's limited harness. | Fully reviewed; superseded by #320/main | Close as superseded after owner confirms #320/main coverage. |
| #197 | `ee2a9b26960a533f8dfdab0691f54be37b9b8be0` | Main contains `src/lib/eyra-human-evaluation.mjs` and `src/lib/evidence-verification.mjs`, but not this PR's dedicated benchmark/annotation preparation and reconciliation scripts (`scripts/benchmark-eyra-review.mjs`, `scripts/evaluate-eyra-human.mjs`, `scripts/prepare-eyra-annotations.mjs`, `scripts/reconcile-eyra-annotations.mjs`). Human judgments and adjudication remain a distinct evidence workflow. | Partially reviewed; unique research-quality tooling remains | Keep open or extract the bounded tools for review; do not claim human scientific acceptance from synthetic fixtures. |

The Phase 7 eight-PR batch added four full and four partial reviews to the prior 19 full / 2 partial individually identified records. At the 57-open-PR audit snapshot the attributable tally was **23 full, 6 partial, 28 without attributable review evidence**. After #896 and docs-only #897 merged, current open inventory was 55: **22 full, 6 partial, 27 without attributable evidence**; #896 remains a verified merged review record. Docs-only #899 reconciled the post-#897 inventory. Seven historic claims from the earlier 20/54 summary remain unassigned/non-additive and require PR IDs plus reviewed SHAs to revalidate.

### Phase 7 execution status

- #896 frozen candidate `8750a2aeb353f0cba6cc7439fde999bf1110bfbd` merged as `1aa51a7c74f340cd160d555c57d4ea38fcc93d1d`. Exact-head checks passed; post-merge Build `48282586902`, Quality Gate `48282586939`, Product Quality `48282586893`, and GitHub Pages `48282586946` passed. Vercel failed on rate limiting and produced no merge-SHA deployment.
- #894 remains at `df064e37eb77a04a8fd21a446b5fbcf0c6f3695f`; all four GitHub workflows pass. Its green Vercel status maps to exact-source deployment `dpl_7zAbVo42WdgWxT6SGyviXtCt3sdF`, but the deployment is CANCELED (target unset), so it is not a usable Preview.
- #897 carries the reconciled audit and product-matrix evidence. Its prior exact-head Build `48285063995`, Quality Gate `48285064128`, and Product Quality `48285064179` passed. PR #898 exact head `03ed1a18e97efcb1ac7910abdcf6dbdc02ba64dc` passed Build `48303839955`, Quality Gate `48303839921`, Product Quality `48303839936`, and disposable PostgreSQL `48303839977`. Browser checks are fixture-based; the durable-storage restart test is a local simulation, not hosted acceptance.
- In a disposable combined checkout, `npm run db:review-plan` reports 46 selected, 6 excluded, 0 plan issues and 4 migration-history risks. `git diff --check` passes. `npm run release:readiness` and `npm run release:full-platform` remain NO-GO. No hosted migration or production database write occurred. #896 merged with authorization; #892/#893 were reopened and remain open, and no source PR closure was authorized.
- The #894 staging runbook above remains gated on a separately verified staging project, source-matched READY Preview, migration-history reconciliation, backup/restore rehearsal, and written owner authorization.


### Supabase branch and deployment identity addendum

- Read-only Supabase branch listing for live ref `kbzjngpzxpniaumlupaa` returned a `main` development branch (`9a412cfd-0ad7-4202-a0ad-c573004a87f7`) with `MIGRATIONS_FAILED`, attached to the live project. It has no data and is not isolated staging; no branch reset, migration, or acceptance is authorized.
- The Vercel project listing contains one `eyloai` project. Exact-source deployment for #894 is canceled as recorded above. For #898 current head `03ed1a18e97efcb1ac7910abdcf6dbdc02ba64dc`, Vercel status is failure (`build-rate-limit`) and source-filtered deployment listing returns zero records. Neither has a usable READY Preview. Earlier green contexts on #894 and prior #898 heads were not READY deployments.
- Staging configuration names are documented, not values: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, Auth Site URL/redirect allow-list and a verified email provider/sender. AI acceptance needs `OPENAI_API_KEY` and `OPENAI_MODEL` plus an approved budget. Stripe test acceptance needs `EYLO_BILLING_TEST_ENABLED=1`, `STRIPE_SECRET_KEY` in test mode, `STRIPE_WEBHOOK_SECRET`, test price IDs and HTTPS webhook URL. Never copy production credentials into staging.


### Final exact-head refresh — 2026-12-09

- PR #896 candidate `8750a2aeb353f0cba6cc7439fde999bf1110bfbd` merged at `1aa51a7c74f340cd160d555c57d4ea38fcc93d1d`. Exact-head and post-merge CI passed; GitHub Pages deployment passed, while Vercel produced no deployment. #892/#893/#895 remain represented; source PRs stay open pending usable Preview and hosted two-account acceptance. #892 and #893 were reopened after the merge operation closed them as unmerged.
- PR #894 remains at `df064e37eb77a04a8fd21a446b5fbcf0c6f3695f`; Build `48154512529`, Quality Gate `48154512546`, Product Quality `48154512442`, and disposable database run `48154512743` PASS. Vercel deployment `dpl_7zAbVo42WdgWxT6SGyviXtCt3sdF` has matching repository, branch and SHA but its actual `readyState` is `CANCELED` and target is null; this is not a Preview. No hosted migration was run.
- PR #898 current exact head `03ed1a18e97efcb1ac7910abdcf6dbdc02ba64dc` has passing Build, Quality Gate, Product Quality and disposable PostgreSQL checks as recorded above. Vercel is failed (`build-rate-limit`) and source-filtered deployment listing is empty.
- Product matrix remains conservative: production status is not promoted, readiness remains NO-GO, and fixture/locally disposable results are not described as hosted acceptance.


### Post-merge verification — PR #896 — 2026-12-09

- Merge commit: `1aa51a7c74f340cd160d555c57d4ea38fcc93d1d`. Post-merge Build `48282586902`, Quality Gate `48282586939`, Product Quality `48282586893`, and GitHub Pages deploy `48282586946` passed.
- Vercel status is `build-rate-limit`; source-filtered deployment listing for the merge SHA returned zero records. The GitHub Pages deployment passed. No database migration or production database write was run.
- GitHub closed #892 and #893 as unmerged during the merge operation. Both were reopened immediately; #895 remains open. None are closed now. Keep all three source PRs open until the matching Preview and hosted two-account acceptance pass.
- Open-PR audit snapshot was 57 before the merge; current REST inventory is 55. The reviewed set remains 23 full/6 partial/28 without evidence at the old 57-PR snapshot; among current open PRs the corresponding count is 22/6/27 after #896 and docs-only #897 merged.


### Phase 8 execution refresh — 2026-12-09

- Main remains `20bdca0d57eb4a27d4ac6bbc8de36def76bce87a`. #896 is merged at `1aa51a7c74f340cd160d555c57d4ea38fcc93d1d`; post-merge Build, Quality Gate, Product Quality and GitHub Pages all pass. Vercel did not deploy the merge SHA. The last known-good frontend is the rollback target; never recreate the insecure legacy owner-unbound RPC.
- #894 exact head `df064e37eb77a04a8fd21a446b5fbcf0c6f3695f`: Build `48154512529`, Quality Gate `48154512546`, Product Quality `48154512442`, disposable PostgreSQL `48154512743` all pass. Vercel’s “success” status maps to source-matched deployment `dpl_7zAbVo42WdgWxT6SGyviXtCt3sdF`, but its `readyState` is `CANCELED` and `target` is null; it is not a usable Preview. No hosted migration was run.
- Read-only Supabase inventory finds live EYLO project `kbzjngpzxpniaumlupaa` as the only active project and unrelated `eqgukmgmmbpxjstleipe` inactive; neither is an authorized isolated staging target. The only live project branch is `main`, attached to the live ref and marked `MIGRATIONS_FAILED`. Its history listing contains 25 migration versions. Local `npm run db:review-plan` selects 46, excludes 6, reports zero plan issues and four history risks. This requires owner-backed history reconciliation before hosted rollout.
- #898 current exact head is `88b935c38d074fde73d203c414bd801100a53bd2`. Build `48316967022`, Quality Gate `48316967033`, Product Quality `48316967059`, and disposable Supabase/PostgreSQL `48316967040` all pass on this exact SHA. Product Quality includes the synthetic browser recovery regression. This head contains the source-reviewed #901 stale-cleanup fix; #901’s Product Quality `48314987920` also passed. GitHub reports Vercel `FAILURE` (`build-rate-limit`, retry in 24 hours); exact-SHA deployment listing is empty, so there is no usable Preview. #898 remains open; do not merge without READY Preview and owner-approved two-account staging acceptance.
- The Discovery regression now includes an ambiguous server response after an insert and recovery in a fresh browser context with persisted auth/localStorage state. This uses synthetic provider/PostgREST fixtures; it does not claim hosted acceptance. The stable query key is a deterministic SHA-256 pseudonym, not anonymity: low-entropy queries may be guessed offline. It avoids storing raw query text in that key; do not describe the hash as encrypted or anonymous.
- Readiness and full-platform release gates remain NO-GO. No production settings, billing, hosted schema, PR closures or deployments were changed.

#### Executable #894 staging sequence (owner-gated)

1. Provide a separate, verified Supabase staging project/ref and confirm its org, project ref, API URL and isolated test-account identities. Do not use the live project or its failed `main` branch.
2. Export a staging backup and rehearse restoring it to a disposable database. Record the restore result and rollback owner.
3. Reconcile staging `schema_migrations` with the reviewed migration plan; resolve duplicate/legacy timestamps and excluded migration side effects. Keep this read-only until owner authorization is explicit.
4. Verify the existing RPC overload and signature in staging, including its current execute grants and owner-binding behavior. Confirm the reviewed replacement migration removes caller-selectable ownership and grants only the intended authenticated role.
5. After written owner authorization, apply only the reviewed migration to staging. Capture the migration record and verify grants, owner mismatch rejection, exact replay/idempotency and stale-client failure in both directions. Never restore the insecure legacy RPC.
6. Build/deploy the exact reviewed frontend SHA to a Vercel Preview. Verify deployment ID, source SHA, target `preview`, and READY state; record required environment-variable names and validate presence without revealing values.
7. With two separate disposable accounts, create/update from account A and verify account B cannot read or mutate A’s records. Exercise retry/idempotency, network interruption, and old/new frontend/database version combinations.
8. Record actual observed results and sanitized evidence. Keep both incompatible version combinations fail-safe. Coordinate the short frontend cutover with the migration window; roll back to the last known-good frontend only if the schema compatibility checks permit it, or fix forward. Never roll back by restoring the insecure RPC.

Owner must configure: a verified, separate staging project/ref and access; reconciled migration history plus backup/restore; source-matched Vercel Preview availability; Auth Site URL, redirect allow-list and verified email sender/provider; server-only `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, public `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, `EYLO_STAGING_SUPABASE_REF` and `EYLO_STAGING_CONFIRMED_REF` set to the same owner-verified ref, and `EYLO_ENVIRONMENT=staging` with `VITE_SUPABASE_USE_PROXY=false`; for AI acceptance, `OPENAI_API_KEY`, `OPENAI_MODEL` and an approved budget; for billing test acceptance, `EYLO_BILLING_TEST_ENABLED=1`, test-mode `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, test price IDs and HTTPS webhook URL. Never copy production credentials to staging.

When the owner supplies the exact staging settings, the guarded command sequence is: `node scripts/verify-staging-config.mjs`; `npm run db:review-plan`; export only private migration version/name metadata and compare it with `node scripts/check-remote-migration-history.mjs /path/to/private-remote-versions.json`; after history, backup and migration approval, verify the Preview identity, then run `EYLO_STAGING_ALLOW_EPHEMERAL_WRITES=YES npm run test:e2e:project-concurrency` using `EYLO_STAGING_SUPABASE_URL`, `EYLO_STAGING_SUPABASE_REF`, `EYLO_STAGING_SUPABASE_ANON_KEY`, `EYLO_STAGING_TEST_OWNER_EMAIL/PASSWORD` and `EYLO_STAGING_TEST_OUTSIDER_EMAIL/PASSWORD` in a protected environment. The runner explicitly refuses the live ref and uses the public anon key, never a service-role key. Full owner setup and safety details are in `docs/STAGING_OWNER_CONFIGURATION.md`, `docs/PROJECT_CONCURRENCY_STAGING_ACCEPTANCE.md` and `docs/STAGING_RESEARCH_RELEASE_ACCEPTANCE.md`.

Local disposable PostgreSQL and fixture-backed CI are free engineering alternatives, but neither proves hosted auth, RLS or Preview acceptance. The account’s remaining hosted-project capacity was not exposed by the read-only connector; the owner must check capacity in Supabase before provisioning. Engineering can continue on local tests, migration review, UI work and source audit meanwhile.


- PR #901 is now closed as merged into #898’s feature branch at `88b935c38d074fde73d203c414bd801100a53bd2`; main did not change. The fix removes the localStorage entry only when its UUID still matches the completed operation, preserving a newer retry. Its exact Product Quality `48314987920` passed. Its green Vercel Preview Comments check was not a deployment: source-matched deployment `dpl_A2m4xfFU78DBVntpZorhxkMJj3rj` was `CANCELED`, target null; Supabase Preview was skipped.

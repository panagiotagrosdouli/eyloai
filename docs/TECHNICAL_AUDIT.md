# EYLO AI technical audit

**Review date:** 2026-12-01
**Repository:** `panagiotagrosdouli/eyloai`
**Main baseline:** `5bab7685b319b1eb6a1019ddf81d0e7c7be6b976`
**Scope:** Current main identity, existing PRs, selected research-discovery and file-metadata code paths, execution/readiness documents, CI evidence, and deployment implications. This is not a full penetration test, exhaustive route audit, scientific validation study, or hosted two-account acceptance.

## Executive assessment

**Release decision: NO-GO for external pilot, public beta, or paid release on the evidence available.** The most recent readiness record supports internal development only. Hosted two-account RLS, staging persistence, provider-backed EYRA acceptance, researcher-reviewed scientific evaluation, and migration-history reconciliation remain incomplete or blocked. Passing CI does not establish those conditions.

The current review identified two verified code-quality/security improvements already in flight: minimize private file metadata returned to the knowledge graph (#712), and expand the RLS probe to detect rows belonging to any third account (#705). No production data, schema, Auth settings, billing, or infrastructure was changed.

## Current repository and release baseline

- `main` is at `5bab7685b319b1eb6a1019ddf81d0e7c7be6b976`, the merge of PR #707.
- #707 changed the EYRA schema-preflight workflow path filters to include every `tests/integration/**` case and added the private-workspace write tests to CI. It did not change application source or the database.
- The main SHA reports a successful Vercel status. Its push also matches the repository's main-branch Vercel production integration and GitHub Pages deploy workflow. The Vercel production deployment was READY for the exact merge SHA. Thus this workflow-only merge initiated normal automated deploy activity; no separate deployment action was taken here.
- The `main` SHA differs from open PR #716's base ancestry, but GitHub currently reports #716 mergeable. Its changes are source and regression tests; its preview/CI is not a production release.
- Local `npm run check` passed against #716 source head `83bfbfbe50eeecec70df0a2e0be0de4e33fda7d4`: imports, both TypeScript projects, ESLint, 1,452 Node tests, production build, and the configured chunk ceiling. The local browser executable is unavailable; browser E2E is delegated to GitHub CI.

## Security and privacy findings

| Priority | Finding | Evidence and disposition |
| --- | --- | --- |
| P1 | External release remains unsupported by acceptance evidence. | Keep NO-GO until an owner-approved isolated staging target supports two synthetic accounts and durable workflow tests. The connected Supabase organization is on Free and at its two-project limit; the owner chose to stay on Free. Production and the unrelated `job` project must remain untouched. |
| P1 | Cross-account read-probe coverage could miss a third owner's rows when it checked only explicit account A/B filters. | Existing PR #705 adds bidirectional `user_id=neq.<caller>` read probes and a synthetic third-owner leak regression. Build, Product quality, and EYLO Quality Gate passed on exact head `e927988b12245d9bcb3485bd2622935934fc80d7`. This strengthens a read-only smoke probe; it does not prove write, Storage, collaboration, or production isolation. |
| P1 | Leaked-password protection is disabled in the last recorded Supabase Security Advisor snapshot. | Enabling it is a Supabase administrator action gated by a paid plan. No upgrade or setting change is authorized; the finding remains blocked on owner approval and cost authorization. Do not broaden RLS to silence the separate service-only rate-limit INFO notice. |
| P1 | Production migration history differs from a local security migration, and replay order has a legacy profile-schema hazard. | Preserve the forward-only review gate. Reconcile exact applied SQL and validate on an authorized disposable/staging database before any hosted migration. The available branch is not accepted staging, and no production migration was run. |
| P2 | Knowledge Graph fetched an unused private file description along with required metadata. | Existing PR #712 removes `description` from the owner-scoped projection and asserts the exact projection in regression tests. On exact head `830e3d044b64515c5c2853f773ed51e09b311128`, 26 focused tests and local full `npm run check` (1,481 tests, typecheck, lint, build and bundle ceiling) passed; Product Quality CI passed. File contents remain unextracted and unindexed. |
| P2 | Public environment credentials need fail-closed checks across configuration and generated frontend output. | The guard is implemented in main: PR #691 head `03e36ed01f06401a06d778f7c122cea5f06f7dc6` is an ancestor of current main, confirmed with `git merge-base --is-ancestor`; its scanner/build/test changes are present in the current tree. GitHub still shows the historical PR as open/non-mergeable, so its status is stale/redundant and requires repository-owner bookkeeping; no additional code change is indicated. No secret values were read or changed in this audit. |

## EYRA, scientific retrieval, and evidence quality

- EYRA has existing read-only owner-scoped workspace tools, consent-gated user-authored memory, explicit write approvals, multilingual routing, and abstract-excerpt checks. Memory entries are not scientific evidence. Hosted provider-backed behavior and human-reviewed answer quality remain unverified.
- PR #711 fixes the memory consent RPC grant failure and export preflight key assumptions. Its exact head `ab3818f73e35e51654d81aa635b0274d87a1f077` passed Product Quality and disposable PostgreSQL preflight. The full disposable Supabase acceptance passed on an earlier ancestor commit (`13d232b`), not the exact current head.
- PR #711 is stacked on the team-read and consent-memory branches (#709/#710); PR #712 is a child of #711. Their branch order must be respected before any main-bound review. No PR was merged here.
- PR #716 rejects OpenAlex catalogue records that lack a recognized work type or a named author, preserves provider type, and labels type in results. It now includes book reviews, conference abstracts, data papers, and software papers with regression fixtures. The official OpenAlex work-type vocabulary distinguishes these categories, including abstract-only conference records: [OpenAlex work types](https://help.openalex.org/data/work-types/).
- On #716 head `83bfbfbe50eeecec70df0a2e0be0de4e33fda7d4`, Build and EYLO Quality Gate passed, while Product Quality exposed that the shared label map did not yet identify conference abstracts. The current head `96e98ee3744750dce3e37e8cc69b1e8cf8a5e491` adds shared human-readable labels and a browser assertion; its exact-head CI is pending. Local full checks passed (1,452 tests), but local browser E2E could not run because Chromium is unavailable. No provider-backed live retrieval claim is made.
- Separate Greek/Greeklish routing work is already open in #713 and clinical-trial intent coverage in #715, stacked on #712/#713. Treat these as related branch dependencies, not duplicate standalone implementations.

## Deployment, infrastructure, and commercial blockers

- The PR #707 merge demonstrates that GitHub workflow-only changes on `main` still cause the repository's automatic production deployment paths. Inspect CI/deployment triggers before every main-bound change.
- Preview deployments are free-tier and have hit the daily Vercel deployment limit. No paid upgrade or paid resource is authorized.
- Supabase Free capacity prevents an isolated hosted staging project. Production migration, production Auth changes, and use of the unrelated inactive project are out of scope.
- Production leaked-password protection requires an owner-managed plan/settings change. Billing remains inactive pending its separate server entitlement, webhook, and failure-path acceptance gates.

## Next acceptance criteria

1. Keep PR #716 open until its exact-head Product Quality/browser run completes and the supported merge-base is rechecked.
2. Complete the #709 → #710 → #711 → #712 dependency review; do not land a child PR independently.
3. Retain the NO-GO release decision until staging identity, two-account RLS, save/reload/export/delete, provider-backed EYRA behavior, and migration-history reconciliation have evidence on a named candidate.
4. Build a frozen, human-reviewed scientific task set with denominators, source checks, disagreements, uncertainty, and failure cases before making answer-quality claims.
5. Keep paid-plan, live Auth, billing, production database, deployment, and customer-facing actions blocked until separately authorized.

## Verification record

- Tests actually run locally: `npm run check` passed on the current-main audit branch head `820f436d00835dfcb41c18b1aeea5a4eccacce43` (1,459 Node tests plus imports, TypeScript, lint, build, and bundle budget). On #716's current source head `96e98ee3744750dce3e37e8cc69b1e8cf8a5e491`, `npm run check` passed (1,452 tests) and focused OpenAlex/publication-type tests passed (4/4); `git diff --check` passed.
- GitHub CI: #705 Build/Product quality/Quality Gate passed; #711 Product Quality and disposable PostgreSQL passed on exact head; #712 Product Quality passed on exact head; #716 Build and Quality Gate passed on current head while Product Quality was still running at review time.
- Local Chromium E2E: blocked because the installed Chromium wrapper points to a missing executable; official browser download was denied by the CDN with HTTP 403. No test result is claimed for that local browser run.
- Deployment, database, Auth, billing, and user-data mutations performed: none.
- Review branches/PRs: existing #705, #691, #711, #712, #716, and documentation PR #717. Production merge or deployment performed: none.


## EYLO-002 follow-up finding (2026-12-01)

### Billing webhook owner/session validation — fixed in draft PR #722

The checkout completion handler previously selected `client_reference_id` before `metadata.user_id` without checking whether both owner fields agreed; it also applied a plan based on metadata without requiring subscription mode, a Stripe subscription ID, or a completed payment state. The signed Stripe event alone did not establish that the fields were internally consistent with EYLO's own checkout contract.

The fix validates a syntactically valid Supabase UUID and rejects conflicting identifiers, then requires `mode === 'subscription'`, a subscription ID, and `paid` or `no_payment_required` payment status before the RPC write. New tests assert invalid events make zero RPC calls and the accepted event binds the exact UUID, plan, customer, and subscription. Focused webhook tests pass 8/8; full local `npm run check` passes with 1,461 tests. The test uses a mock RPC and is not Stripe or hosted billing acceptance. See [PR #722](https://github.com/panagiotagrosdouli/eyloai/pull/722), head `8a54a96634e9b2d004ffd0efe25da33403176714`.

This finding does not activate billing. Checkout creation remains explicitly disabled outside confirmed isolated Stripe test mode. Live billing lifecycle, portal/cancellation, webhook deployment, and entitlement reconciliation still require separate acceptance. No billing settings or databases were changed.

### PR #716 exact-head CI correction

Exact-head Product Quality at #716 commit `96e98ee3744750dce3e37e8cc69b1e8cf8a5e491` failed the deterministic partial-retrieval script because its synthetic OpenAlex result omitted the newly required `type`. The real behavior was intentional; the fixture contradicted the provider-type validation. Commit `9590398d806921cf4b120859bf4532c894fa77f4` adds `type: 'article'` to that fixture. Build passed on the updated commit; Product Quality/browser and EYLO Quality Gate were still running at checkpoint time. No provider-backed result quality is inferred from this fixture.


### Meeting invitation acceptance race — fixed in draft PR #723

Source review found that native meeting invitation acceptance validated token, recipient, pending status, and expiry in a read, then performed a privileged service-role PATCH filtered only by row ID. A revocation/reissue between those requests could let a stale request mutate the updated row; overlapping acceptance requests were also not guarded by a conditional transition.

PR #723 uses a single conditional PostgREST PATCH that repeats the exact invitation hash, meeting, recipient, `status=invited`, and unexpired deadline, asks for the updated row, and reports success only if precisely that row now belongs to the authenticated user with accepted status. A synthetic race regression makes the compare-and-set return no rows and confirms the handler returns conflict. Focused meeting tests pass 4/4; full local `npm run check` passes with 1,460 tests. The test is mocked, so hosted PostgREST/RLS concurrency is not verified. No hosted database or production data was changed. See [PR #723](https://github.com/panagiotagrosdouli/eyloai/pull/723), head `a1738a6934300b57a3d0fef20450b6421198c473`.


### Updated EYRA stack review (2026-12-01)

- #709 and #710 are merged; #711 remains open based on the #710 stack. #712 is a child of #711 and its metadata-only graph design keeps private file descriptions/content outside graph evidence.
- The #712 → #713 and #713 → #715 child branches had become diverged as parent fixes were added. Both children now include their latest parent using non-force merge commits: #713 head `edc443ab6dc0db6dad70ff49f266c980ec821b38` and #715 head `47664f01854c1e0f2d8e42c7c35336f5423758c2`. Local full checks on the combined source trees passed (1,504 and 1,506 Node tests respectively, with import/type/lint/build checks). Updated-head Product Quality was still running. This repairs stack lineage; it does not prove Greek or clinical retrieval quality against live providers or researchers.


### Main-base compatibility of the EYRA memory and multilingual stack

The open #711→#712→#713→#715 tail is based on a much longer branch lineage rooted at #692. PR #692 directly targets main but its head `e48c3ca4ecc3d9cec1a0a4b12d3d5b9dcd225870` is 71 commits behind current main `5bab7685b319b1eb6a1019ddf81d0e7c7be6b976` (merge base `970c4f4e47d781b984ac0c666c8ccd32d2d1d4be`). Intervening feature PRs #693–#710 include merges into parent branches rather than main, so green CI/mergeability relative to a feature base does not prove current-main compatibility. The bottom of the stack was synchronized and its local checks passed, but main refresh and review of the complete chain remain a blocker before landing those PRs.

Separate root #701 was safely refreshed to current main in head `602572474971086e3e49a44afec4db09906503b4` using a non-force merge. Its combined source passes the local full check (1,464 tests); exact-head Build and Quality Gate passed while Product Quality ran. This is bounded intent routing and does not demonstrate general semantic reasoning or scientific answer accuracy.


### Root refresh update

Open multilingual root PR #692 has now been merged with current main on branch head `18f68ee5975bd59c3b11cf027cd2bfc29df64a18`; the exact combined source tree passed local full checks (1,462 tests). This removes the 71-commit lag at that root. Descendant PRs #693–#715 have not yet incorporated the refreshed root; their branch-level checks are not current-main evidence until the change is propagated and rerun through the chain. Root PR #701 was separately refreshed to main at `602572474971086e3e49a44afec4db09906503b4` and passed local full checks (1,464 tests); exact-head Product Quality was still running.


## Latest PR and security review (2026-12-01)

PR #711's consent-RPC correction is technically supported by local full-check evidence on exact source head `ab3818f73e35e51654d81aa635b0274d87a1f077`, plus exact-head Product Quality and disposable PostgreSQL preflight. The correction removes the RPC's explicit update to trigger-owned `updated_date`; its fixture now uses the database-generated ID, and the export preflight derives each table's real primary key. This does not constitute hosted migration authorization or production schema acceptance.

A current-main refresh simulation against #711's base branch found eight content conflicts: `src/pages/CollaborationTools.jsx`, `src/pages/Habits.jsx`, `src/pages/Life.jsx`, `src/pages/StudyPlanner.jsx`, `supabase/migration-review-plan.json`, `tests/integration/complete-products-postgres.sql`, `tests/life-workspace.test.mjs`, and `tests/supabase-reconciliation-manifest.test.mjs`. No remote ref was updated by this simulation. Treat the stacked PR as base-dependent until these conflicts are reconciled and the new exact head passes.

Root #692 is refreshed at `18f68ee5975bd59c3b11cf027cd2bfc29df64a18`; immediate child #693 now includes that root at `acef7b8dba88abc07364e44037ad99388cddce2f`. Local full check passed on its exact tree (1,466 tests); exact-head Product Quality remained in progress at last poll.

PR #716's OpenAlex filtering and human-readable record-type labeling are green on exact head `9590398d806921cf4b120859bf4532c894fa77f4` (Build, Product Quality and Quality Gate). The work distinguishes conference abstracts and does not infer peer review. Its deterministic provider-fixture tests are not evidence of live retrieval quality.

Security follow-ups #722 and #723 remain open drafts: checkout entitlement handling validates matched UUID identities and paid subscription sessions; meeting invitation acceptance uses a token-bound compare-and-set. Their synthetic tests and CI passed, but hosted Stripe/PostgREST, Auth isolation and production workflows remain unverified.

Warning: truncated output (original token count: 1880)
Total output lines: 40

Warning: truncated output (original token count: 20238)
Total output lines: 366

Warning: truncated output (original token count: 20158)
Total output lines: 364

# EYLO total execution tracker

**Updated:** 29 November 2026 (Europe/Athens)

**Repository baseline:** `875594a1f1bfde180c8a59585eb8d9eb74bc8a7b` (main after PR #648; repository-owner merges only)

**Working branch:** `codex/scholarly-recovery-acceptance-final-20261128` (PR #649 continuation plus verified EYRA outcome correction; no production schema or data mutation)

## Current production and staging evidence — 28 November 2026

| Checkpoint | State | Evidence and limit |
|---|---|---|
| Production deployment | READY AFTER EXTERNAL MERGE; SEARCH BROKEN; RELEASE NO-GO | After PR #640 was merged remotely, Vercel created production deployment `dpl_2g4yE6XtaDUC3ju3PNdnEMp2VLVX` at main SHA `84dac94257c879a7afa79fab8b8289aca7e6317f`; it reports READY. The merge/deployment were not initiated by this task. Read-only runtime and catalog diagnostics now confirm discovery stops at an absent provider-cache RPC before any source is contacted. No authenticated product acceptance was performed against it. |
| PR preview deployment | READY at current recorded head | Vercel deployment `dpl_549EYYL3qkMQvFxBLW8HY5HyWy7g` is READY for `20fde1931c24f54576fd2b631896068f3da738f7`. The preceding `993df372` preview lookup was affected by a build-rate-limit error; the later exact-head deployment completed without quota bypass, plan change, or purchase. |
| Production Supabase | BLOCKED BY MISSING MIGRATIONS | Read-only inventory confirms 19 applied migration versions and 34 public tables, all listed with RLS. Missing: eyra_conversations, eyra_messages, eyra_agent_runs, eyra_agent_actions, grant_applications, meeting_participants, eylo_directory, eylo_teams, eylo_team_invites, eylo_team_members, eylo_connections, eylo_community_posts, eylo_peer_reviews, eylo_feedback, eylo_api_tokens, eylo_api_token_events. The discovery coordination migration `20261128145000_scholarly_provider_coordination.sql` is also absent from live migration history; its three tables and four RPCs are missing. No migration was applied.
| Billing and AI capability | OBSERVED | Production `/api/capabilities` returns `ai=true` and `billing=false`; billing remains disabled. Missing database tables still make durable EYRA persistence unavailable. |
| Hosted staging | BLOCKED BY FREE PROJECT CAP | Supabase rejected the authorized `eyloai-staging` create request in `panagiotagrosdouli's Org` / eu-north-1 at the Free two-project limit. `eyloai` is active; unrelated `job` remains inactive and untouched. Owner action: Supabase Dashboard → organization → Projects → New project in an isolated free-capacity organization/provider, or separately authorize paid capacity. No purchase is authorized. |
| Consolidated acceptance candidate | MERGED INTO MAIN; PRODUCTION RELEASE NO-GO | PR #640 was merged remotely at 2026-11-28 17:53:51 UTC as merge co…380 tokens truncated… run `46172142173`; EYLO Quality Gate `46172142196`; disposable PostgreSQL/Supabase acceptance `46172142165`; Product Quality `46172142188`. All four completed successfully for exact head `20fde1931c24f54576fd2b631896068f3da738f7`. Current post-merge follow-up SHA `04b670bd2c7569eca122643eb7f65815a2116ebc` has no Actions run and no Vercel deployment record, so the new grant-context change remains locally verified only.

The disposable stack replayed the reviewed migration order and verified privileges; its `full-local-supabase-acceptance` job and each substantive step completed successfully. It exercised real local Auth, PostgREST and Storage with two synthetic users. Logs explicitly report passing signup/login/refresh/session restoration/logout/account switching, all 17 required table accesses, project persistence and cross-account read/update/delete isolation, EYRA snapshot RPC and ordered-message persistence/isolation, the production EYRA run API's list/detail/cancel/delete and cross-account denial, real Storage upload/download and cross-account path isolation, owner-scoped workspace export, and privacy deletion that reauthenticated, removed Storage and owner data, and preserved the other account. The only skipped acceptance-job step was sanitized failure diagnostics, conditional on a failure; it is not an acceptance test. Network requests were restricted to loopback. Product Quality's job and all substantive checks completed successfully, with no product acceptance step skipped, including terminal-stream/browser auth, exports/navigation, learning flows, deterministic relevance, and source→evidence→literature-review→proposal coverage. These are CI/disposable-environment results, not hosted user acceptance or scientific validation.

### Production discovery root-cause verification — 28 November 2026 (read-only)

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| Request lifecycle | ROOT CAUSE CONFIRMED | In Vercel mode the handler first calls `consume_discovery_rate_limit`, then `scholarlyProviderCoordinator.readCache`, and only then reserves a provider lease and contacts a scholarly service. Production edge logs in the 17:30–18:30 UTC window show 33 quota RPC requests returning HTTP 200 and 32 first cache-RPC requests returning HTTP 404. The request stops at this cache call, before OpenAlex, Semantic Scholar, Europe PMC, Crossref or arXiv is contacted. The 503 does not establish a source-index outage. |
| Production configuration and quota | CONFIGURED / ACCEPTING REQUESTS | Vercel production environment metadata contains `VITE_SUPABASE_URL`, a publishable-key variable, and `SUPABASE_SECRET_KEY`; no secret values were read. `public.consume_discovery_rate_limit(text,integer,integer)` exists with `EXECUTE` granted to `service_role`, and the successful edge logs prove that the production URL and service credential work for the quota operation. This excludes missing credentials and quota RPC permission as the observed cause. |
Warning: truncated output (original token count: 3095)
Total output lines: 40

| Provider coordination RPCs/tables | ABSENT FROM PRODUCTION | `pg_proc` has no `read_scholarly_provider_cache(text)`, `reserve_scholarly_provider_slot(text,text,integer,integer,integer)`, `finish_scholarly_provider_request(text,uuid,integer,integer)`, or `write_scholarly_provider_cache(text,text,text,text,integer)`. The tables `scholarly_provider_state`, `scholarly_provider_leases`, and `scholarly_response_cache` are also absent. Thus lease, cache, and cooldown state cannot be used; the code fails closed before any upstream fetch. |
| Existing migration | SOURCE EXISTS; LIVE VERSION NOT APPLIED | `supabase/migrations/20261128145000_scholarly_provider_coordination.sql` exists on `main` and PR #641 with the same blob SHA `0a9d7a076b34ac2be77a3fc1be6422be756b9e73`. It creates three private RLS-enabled tables and four `SECURITY DEFINER` functions with empty `search_path`; it revokes function execution from `PUBLIC`, `anon`, and `authenticated`, and grants it only to `service_role`. Production’s 19-version migration list omits `20261128145000`. The Supabase development branch reports `MIGRATIONS_FAILED`. |
| Repair/reconciliation | BLOCKED; NO PRODUCTION CHANGE | First reconcile schema, backup and migration ledger on an isolated staging target; replay the existing migration there; verify exact RPC signatures, grants, reservation/cache/cooldown behavior and rollback/recovery. Only after that should an owner separately authorize production migration. The SQL is non-idempotent and must not be blindly replayed or marked applied. The connected Free org is at its two-project cap, so isolated staging is unavailable without new capacity. No duplicate migration, quota bypass or coordination fallback is appropriate. No production DDL/data write was issued. |
| Synchronized PR #641 checks | PASS ON CODE-BEARING HEAD `b0be5503ab4e1b4f8e5a13c97661867e85834ce5` | Build `46176745320`, EYLO Quality Gate `46176745376` (including disposable PostgreSQL/RLS and legacy-schema checks), and Product Quality `46176745397` all passed. Product Quality installed GitHub Chromium and passed the coordinator-attribution E2E plus the existing browser suites. The tracker-only commit follows the tested code-bearing head; no database migration files changed. Vercel preview failed with `api-deployments-free-per-day` and no deployment was produced. |
| Source results | NOT GENERATED | Since the request fails before upstream fetch, this diagnosis generated no scholarly provider results, DOI verification or citation support. |

Vercel runtime-log lookup for the one-hour window returned a Hobby-plan retention-limit error, not an empty result. The Supabase edge path/status aggregation is the direct hosted request evidence.
### Functional acceptance registry

| Feature | Source status | Automated evidence | Hosted acceptance |
|---|---|---|---|
| Database migrations and required tables | IMPLEMENTED | EXACT-HEAD CI PASS: disposable stack replay, privilege preflight and 17 table access; loca…1595 tokens truncated… adds bounded EYRA-plan context to grant drafting; local `npm run check` passed with 1,364 tests, including 43 related grant/proposal/scientific-review tests. Local Supabase acceptance covered project persistence, owner isolation, EYRA snapshot/run API and workspace JSON export. These are software checks, not scientific validation | NOT RUN as one hosted authenticated browser journey: isolated staging/provider access unavailable; require human evidence/provenance and scientific review |
| BibTeX and RIS exports | PARTIALLY_IMPLEMENTED | Exact filtered/project-linked browser flows exist in `tests/e2e-library-context.mjs`; direct format tests passed (16 citation tests), including DOI/URL safety, author separation, escaping and 500-record boundaries. Browser execution blocked here by missing Playwright Chromium | NOT RUN in a live authenticated browser; no claim that provider metadata or citation support is independently verified |
| PDF and DOCX exports | PARTIALLY_IMPLEMENTED | Full local suite passed; grant-proposal test generates a real DOCX Blob, unzips its Office package and inspects actual `word/document.xml`; generated PDF input is parsed with page provenance in `grant-call-document.test.mjs` (3 focused tests passed). Pitch-deck PDF button has no local browser download acceptance | NOT RUN for final researcher-facing download/reopen/browser acceptance; inspect a PDF and DOCX from the complete staged research journey |
| Stripe subscriptions and entitlements | PARTIALLY_IMPLEMENTED | Deterministic tests in repository; live billing capability remains false | BLOCKED: authorized Stripe test-mode setup; live billing remains disabled |
| Frontend routes and interactive controls | PARTIALLY_IMPLEMENTED | Exact-head Product Quality passed; local full unit/integration suite passed (1,363/1,363); local build passed. `test:e2e:library`, `test:e2e:learning`, and `test:e2e:eyra-stream` were attempted with system Chromium and could not launch because `/usr/bin/chromium` delegates to missing `/usr/lib/chromium/chromium`; bundled Playwright Chromium is absent | BLOCKED by browser runtime and isolated staging; no control-by-control browser pass claimed |
| Accessibility and English/Greek localization | PARTIALLY_IMPLEMENTED | Source tests and full product suite passed; accessibility test coverage includes keyboard focus/skip-link and mobile navigation contracts; citation outputs preserve Greek/Unicode in fixture coverage | HUMAN_REVIEW_REQUIRED: actual screen reader, keyboard, viewport, and side-by-side English/Greek acceptance not executed |
| Monitoring, backup and recovery | PARTIALLY_IMPLEMENTED | Operational runbooks/source checks only | BLOCKED: owner confirmation of backup retention, restore exercise, alerts and support routing |
| Production release | BLOCKED | Exact-head candidate CI passed | RELEASE_APPROVED: NO; production deployment/migration requires separate authorization and release gates |

### Open feature branches not included in PR #640

Warning: truncated output (original token count: 3012)
Total output lines: 40

| Pull request | Current review state | Evidence / required action |
|---|---|---|
| #627 Scientific quality and grant provenance | OPEN, mergeable=false; stale base | Reviewed against PR #640. Conflict-resolution comparison found no necessary unique code delta to bring over as a stale branch merge; its claim-review, inferred-requirement and grant invalidation behaviors are represented in #640's current tree. A new bounded EYRA-plan-to-grant-context regression was added on #640. Keep #627 unmerged until its owner closes or rebases it; exact-head #640 checks remain the acceptance evidence. |
| #604, #616, #620, #628 | OPEN, based on older main and overlapping #627 paths | Do not merge independently. Compare their unique hunks against rebased #627, preserve only verified differences, then close duplicates after consolidation. |
| #621 Grant Proposal workflow | OPEN, stale base; exact Product Quality run #2231 failed | Inspected its exact-head failure: `Verify canonical timer, quiz and learning workflows` timed out waiting for “Inspect provenance and confirm critical requirements” in `ResearchProposalBuilder`; subsequent product steps were skipped. #640's current-head Product Quality passes the complete suite and its existing grant builder has separate call-provenance validation, so do not merge this stale branch without a successful rebase and review of its added UI/engine code. |
| #619 Career feed; #602 landing browser check | OPEN and divergent from current main | Rebase only if still supported product scope; otherwise close as stale. |

These branches are not part of the #640 candidate, so their functionality is not counted as release-ready here.

**Release decision: NO-GO.** Main is at `84dac94257c879a7afa79fab8b8289aca7e6317f` and Vercel reports its production deployment READY. The merge and resulting automated deployment happened remotely and were not performed by this task. The Supabase project remains missing the 16 application tables listed above. This task applied no production migration, sent no live AI request, changed no billing, bought no infrastructure and did not touch the unrelated `job` project.

**Owner actions:** provide an isolated free-capacity Supabase organization/project (the connected Free organization is at its two-project cap); configure preview to that isolated project; complete hosted two-account/provider/EYRA/export/deletion acceptance; establish and verify production backup/restore and approve the forward-only migration rollout; configure authorized OpenAI/Stripe test-mode access; enable main protection with required independent review and checks; obtain human scientific, accessibility, privacy/legal and pilot sign-off. Paid infrastructure and production changes remain unauthorized.

Historical rows below retain prior evidence; current status above supersedes stale checkpoints.

### Exact-head local acceptance execution — 28 November 2026

| Workflow / artifact | Result | Executed evidence and boundary |
|---|…1512 tokens truncated…despite narrow cascade grants. Root cause: project-delete unlink triggers performed redundant `UPDATE` statements as the Auth role. The new pending migration skips those four updates only when `current_user = 'supabase_auth_admin'`; ordinary owner-driven project deletion still unlinks linked records. The acceptance harness now tests both behaviors using synthetic project-linked flashcard decks. No hosted migration was applied. |
| Missing hosted token audit table | SOURCE REPAIR IMPLEMENTED; LOCAL REPLAY PENDING | Added a forward-only owner-scoped `eylo_api_token_events` migration. A trigger records token creation/revocation without secrets or hashes; authenticated clients can read only their events and cannot create, update or delete events. The collection is included in workspace export and account deletion follows its Auth foreign-key cascade. The 13 foreign-key indexes remain intact; no unused index was removed. |
| Distributed scholarly provider controls | SOURCE REPAIR IMPLEMENTED; MULTI-INSTANCE REPLAY PENDING | Added PostgreSQL-backed provider pacing/concurrency leases, duplicate in-flight query coalescing by opaque cache key, Retry-After cooldown state, three-failure circuit cooldown, shared successful-result cache with TTLs and bounded cleanup. Vercel discovery requires shared coordination before calling a provider; a coordination outage fails closed, and provider HTTP 429s are never retried unless existing bounded Retry-After rules allow it. The full-stack harness issues concurrent calls from eight independent clients to test atomic quotas, single-slot leasing, duplicate suppression and cache expiry. Exact-head CI exposed a pre-lock timestamp race that misclassified waiting calls; the timestamp is now sampled after the provider-row lock and a regression assertion was added. No live provider credentials or test calls were used. |
| Local source checks | PASS; EXACT-HEAD CI PENDING | `npm run check` passed: imports, both TypeScript projects, lint, 1,361/1,361 Node tests, production build and chunk ceiling. Targeted migration/reconciliation tests pass (15/15); `npm run db:review-plan` verifies 34 selected / six excluded local-only replay migrations; `npm run db:reconcile-manifest` verifies 40 files (33 observed baseline + seven pending) and 19 historical SQL fingerprints (18 exact, one known divergence). This workspace has no Docker/Supabase CLI, so the real stack acceptance must run in GitHub Actions. |
| Disposable PostgreSQL compatibility | FIXED IN CURRENT CANDIDATE; RERUN PENDING | The quality-gate run revealed that the curated restoration copy of `complete-products-postgres.sql` still contained three token-event assertions even though the local checkout had moved those assertions to the canonical-only fixture. The historical restoration test now removes only those three assertions; token creation and authorization checks remain, and canonical replay still verifies event persistence, owner isolation, write denial and Auth cascade. |
Warning: truncated output (original token count: 2386)
Total output lines: 40

| Latest exact-head full-stack result | DELETION REACHED; DATABASE CLEANUP CHECKER FIXED LOCALLY; RERUN PENDING | Candidate `ee1ad6b7d6cee92b60e8cd00f72b597cd7e0da94` started the complete local stack, applied the reviewed migrations and passed Auth privilege assertions. Real two-account Auth, PostgREST, Storage, RLS, persistence and export flows ran through the account deletion endpoint; account deletion returned complete and Auth user A was absent. The harness then attempted to inspect revoked EYRA tables through PostgREST using service-role credentials, which correctly returned permission denied. This was an acceptance-harness access error, not an Auth deletion failure. The harness now verifies synthetic cleanup counts with direct read-only SQL against the disposable PostgreSQL container and prints only counts; it retains authenticated checks for the surviving account. |
| Exact-head CI inventory | PARTIAL PASS ON `ee1ad6b7d6cee92b60e8cd00f72b597cd7e0da94`; CLEANUP ASSERTION RERUN PENDING | Build run `46165571341` PASS and EYLO Quality Gate `46165571342` PASS, including its disposable PostgreSQL preflight and curated restoration tests. Full Supabase run `46165571344` passed stack startup, replay, Auth grant assertions, two-user workflows and Auth account deletion, then failed only when the harness used PostgREST to inspect intentionally revoked `eyra_conversations`. The revised direct database verification requires new exact-head CI. Product Quality run `46165571338` was still running at last check. The latest key-read migration grants only `SELECT(owner_id)` when that storage metadata column exists, and the independent disposable PostgreSQL preflight passed on this exact head. |
| Release posture | NO-GO for external launch | Hosted staging remains stopped by the owner’s Free-plan decision. CI acceptance is local-only; it cannot be represented as hosted acceptance, scientific/human review or production approval. |

## Final commercial readiness directive — 28 November 2026

| Gate | Current decision | Evidence / next action |
|---|---|---|
| Minimum researcher release | Defined as authenticated project → source discovery → private evidence → EYRA/literature/methodology/proposal drafting → export/reopen → two-account isolation | Source workflows and CI tests exist; the authenticated hosted journey is NOT RUN. Scope and status are in [EYLO_COMMERCIAL_READINESS_2026-11-28.md](release/EYLO_COMMERCIAL_READINESS_2026-11-28.md). |
| Launch mode | MODE A — internal development; public beta and paid beta NO-GO | No authorized hosted researcher acceptance, legal review, or human scientific review is recorded. Mode B requires owner-confirmed isolated test identities and approved synthetic account writes. |
| Billing and support | DISABLED / NOT VERIFIED | Production billing and contact delivery are disabled. No test-mode Stripe lifecycle, functioning support response or purchased infrastructure is evidenced. Do not enable payments or choo…886 tokens truncated…. Current organization is Free; no plan or Auth setting was changed. |
| Candidate schema gaps | INVENTORIED; FORWARD-ONLY REPAIR PREPARED | Read-only catalog query found 16 required tables absent: EYRA conversation/messages/runs/actions (4); grant applications (1); meeting participants (1); and 10 collaboration/API tables. This reconciles the live 34-table catalog against the required-table manifest. Source migrations for several domains exist, but the hosted catalog does not contain them despite recorded migration history. `20261110_native_video_meetings.sql` is included in disposable local replay with owner/invitee RLS checks; hosted table absence still requires staging replay and catalog comparison. |
| Foreign-key advisories | 13 INDEX FIXES PREPARED | Added additive `CREATE INDEX IF NOT EXISTS` statements for all 13 advised FKs, with catalog regression assertions. No index was removed. Migration is pending and has not been applied to any hosted database. |
| Unused-index advisories | EVIDENCE INSUFFICIENT TO REMOVE | The 39 advisor findings were rechecked against `pg_stat_user_indexes`; `stats_reset` is null, many affected tables are empty/small, and there is no representative interval. Preserve indexes until actual workload/retention-window evidence is collected. |
| Provider resilience | SOURCE REPAIR IN PROGRESS | OpenAlex query-specific spacing (100 ms general / 1 s for >5 boolean operators), Crossref (1 s without registered contact / 334 ms with contact), Semantic Scholar (1 s), and arXiv (3 s) are enforced in the discovery worker. Added bounded equal jitter for tra…238 tokens truncated…tripe test lifecycle, privacy deletion/export, backup/restore, or operational incident evidence exists. Production remains untouched. |

**Current owner action:** none. The owner explicitly chose to stay on Free and stop staging. No paid infrastructure or replacement project is authorized; do not touch `job` or production. If the owner later changes that decision, the exact Supabase route is Dashboard → organization `panagiotagrosdouli's Org` → Billing, followed by creation of an isolated EU staging project; the previously quoted Pro + project estimate was about $35/month before usage/overages and requires a fresh billing preview. Hosted use would additionally require separate staging Auth/SMTP, Storage, Vercel Preview-only `VITE_SUPABASE_URL` and public key, server-only Supabase key, and bounded AI credentials only after a cost cap is approved. The current no-cost path is the unlinked full Supabase stack in GitHub Actions, using loopback endpoints, synthetic credentials and a disposable database that is destroyed after the run. Its successful completion will still be local acceptance, not hosted acceptance.

### Exact-head CI and preview follow-up — 28 November 2026

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| Source revision | VERIFIED | Policy-correction source head: `ac0d87895f4b166e23f1ef84a4880b247ab9cf47` on PR #631. |
Warning: truncated output (original token count: 2615)
Total output lines: 40

| Product Quality | PASS | GitHub Actions run `46143802155` completed successfully on that exact source head, including product workflow/browser suites and discovery gateway/partial retrieval coverage. |
| EYRA PostgreSQL preflight | PASS IN DISPOSABLE CI DATABASE | GitHub Actions run `46143802101` completed successfully on that exact source head; it executed migrations and negative RLS/grant controls in a disposable PostgreSQL instance. It is not staging or production validation. |
| Vercel preview | READY; ACCESS RESTRICTED | Preview deployment `dpl_2NmAKkzAV2eAQNHun9Yh1CbKZHoX` was built from the same source head. Vercel SSO protected the preview, so authenticated hosted acceptance was not performed. |
| Release gate | NO-GO | Re-run of `npm run release:readiness` at the exact source head recorded `NO-GO`. Staging identity, two-account hosted auth/isolation, privacy deletion, operations, and human/legal evidence remain unrecorded. |

The local `npm run check` remains PASS (1,344 tests; typecheck, lint, build and bundle budget). Production remains on `main` SHA `20da2b2943479909de75c8b8ad5ccdd1fdfb31c3`; no production or database settings were changed. Discovery on production returned 24 papers from three of five indexes; OpenAlex and Semantic Scholar reported HTTP 429 and the UI disclosed partial retrieval. The current exact-head checks validate the policy correction in CI, but do not establish hosted acceptance or release authorization.


**Revalidated candidate:** PR #630 exact head `8983a3c774c9a24b1859eaa0a5cd0f7d3a8e02bb` (ready for review; not merged). Exact-head Build run `46138731826`, EYLO Quality Gate `46138731804`, Product quality `46138731812` and Vercel preview `dpl_CWoEDK2jCDtXiTapGyfkc9pRD7ra` passed. Local `npm run check` passed on this SHA after a clean `npm ci`: imports, both TypeScript projects, ESLint, 1,340 Node tests, Vite build and chunk budget. This is source/CI evidence only; production remains NO-GO.

**Live migration reconciliation:** Read-only inventory on 2026-11-28 reconfirmed 19 applied migration versions, 34 public tables with RLS enabled, 18 exact historical SQL fingerprints and one known divergent `security_hardening` fingerprint from the 2026-11-20 statement snapshot. The reproducible snapshot and local verification are [supabase-reconciliation-2026-11-28.json](release/supabase-reconciliation-2026-11-28.json) and `npm run db:reconcile-manifest`. Missing EYRA conversation/run tables, grant applications, meeting participants and ten collaboration/product tables remain. The available Supabase branch reports `MIGRATIONS_FAILED`; no disposable local PostgreSQL runtime is installed and no staging migrations were applied. Production and the unrelated inactive job project were untouched.

## Phase III continuation — forward-only learning RLS correction

| Item | Status | Implementation, files, tests and remaining limits |
|---|---|---|
| Learning lesson-progress RLS predicate | AUTOMATED_TESTS_PASSED; HOSTED ACCEPT…1115 tokens truncated…expected advisory for large optional chunks; no source files were changed during this run. |
| Migration snapshot and local plan | PASS LOCALLY; REMOTE BLOCKED | `npm run db:reconcile-manifest` verified 33 migration files and 19 historical SQL fingerprints (18 exact, one recorded divergence). `npm run db:review-plan` verified a local-only plan with 26 selected and seven excluded migrations, but explicitly reports `remote_application_authorized=false` and `remote_history_verified=false`; legacy timestamp/history hazards remain. No migration was applied. |
| Release readiness and configuration | NO-GO / INCOMPLETE | `npm run release:readiness` returned `NO-GO` for this exact SHA, with production unauthorized and hosted identity, staging, preview, privacy, UX, operations and human review evidence missing. `npm run config:check` reports required server/provider settings absent in this local environment; it printed no secret values and made no network requests. |
| Current production identity | VERIFIED | Vercel deployment `dpl_B9dSu4itqxXuajZhHUjkWhxQEdEz` and public `/release.json` both identify production `main` at `20da2b2943479909de75c8b8ad5ccdd1fdfb31c3`. This production SHA differs from PR #631; hosted observations below are not acceptance of the PR candidate. |
| Public discovery browser journey | PARTIALLY BROWSER-VERIFIED ON PRODUCTION | On `https://eyloai.vercel.app/discover`, the homepage preview tabs switched between Discover and EYRA, and the Climate change adaptation example opened a real source-linked search. The page returned 24 deduplicated papers from three of five indexes, four institutions and no researcher profiles. It explicitly identified OpenAlex and Semantic Scholar HTTP 429 rate limits and exposed partial retrieval; this is a transparent external-provider limitation, not a verified search defect. Search retry, export, save, authentication and protected workflows were not exercised. |
| Local Playwright browser | BLOCKED; alternatives investigated | `npx playwright install chromium` was attempted from the official Playwright installer but its CDN returned HTTP 403 `Site Unavailable` on all retries. `/usr/bin/chromium` exists as a wrapper, but no runnable Chromium binary is installed. The hosted public journey was still exercised in the cloud browser; local Chromium and database-backed browser E2E remain unverified. |
| Exact-head hosted checks | PARTIAL PASS | Product Quality run `46143802155` and EYRA disposable-PostgreSQL preflight run `46143802101` both completed successfully on source head `ac0d87895f4b166e23f1ef84a4880b247ab9cf47`. Vercel preview `dpl_2NmAKkzAV2eAQNHun9Yh1CbKZHoX` is READY but protected by SSO. These checks do not establish authenticated hosted acceptance, staging acceptance, or release readiness. |

No application code, production deployment, credentials, hosted database, billing, or user data were changed by this execution update.

### 28 November live schema recheck and forward-only policy correction
Warning: truncated output (original token count: 2210)
Total output lines: 40


| Checkpoint | Result | Evidence and limit |
|---|---|---|
| Supabase project and migration identity | VERIFIED READ-ONLY | Connected Supabase metadata identifies `eyloai` project `kbzjngpzxpniaumlupaa` as `ACTIVE_HEALTHY`, PostgreSQL `17.11.0.003`. Its 19 applied migration versions match the reconciliation snapshot. The only listed development branch remains `MIGRATIONS_FAILED`; it is not an accepted disposable target. |
| Live lesson-progress policy | DEFECT CONFIRMED; NO BYPASS ESTABLISHED | Direct `pg_policy` inspection confirms the policy `WITH CHECK` contains `l.course_id = l.course_id` because the unqualified name resolves to the inner `learning_lessons` row. The validated composite FK `(lesson_id, course_id, user_id)` still enforces lesson/course/user consistency. This is a redundant and misleading policy predicate, not evidence of cross-account access. |
| Forward-only correction | IMPLEMENTED IN SOURCE; DATABASE VALIDATION BLOCKED | Added `20261128122000_learning_lesson_progress_policy_qualification.sql`, which explicitly compares `l.course_id` with `learning_lesson_progress.course_id`, plus a catalog assertion in the disposable-PostgreSQL regression. It is marked pending and not applied to the observed project. Actual PostgreSQL validation still requires the CI disposable database runner or an approved isolated database. |
| Live security/performance advisors | OPEN FINDINGS | Security advisor still reports leaked-password protection disabled (WARN) and the RLS-enabled service-only discovery rate-limit table with no client policy (INFO). Performance advisor reports 13 unindexed foreign keys and 39 unused indexes; the unused-index advisory alone does not justify removal. |
| Updated local migration plan | PASS LOCALLY; REMOTE BLOCKED | `npm run db:reconcile-manifest` verifies 34 files as 33 files at observation plus one SHA-pinned pending migration; historical SQL remains 18 exact matches and one known divergence. `npm run db:review-plan` passes with 27 local replay migrations and seven exclusions, while remote history/application remain explicitly false. |

Production remains NO-GO. No production migration, policy, Auth setting, data, or billing state was changed.

### 28 November policy-correction batch — local verification

- Added a forward-only RLS policy migration that qualifies the outer `learning_lesson_progress.course_id`; added a catalog regression to the disposable PostgreSQL learning integration and source/manifest regressions.
- `npm run check` passed locally after the change: imports, both TypeScript projects, ESLint, **1,344 tests**, Vite build and configured chunk budget. Build warnings remain for existing optional chunks and Rollup import splitting.
- `npm run db:reconcile-manifest` passes with 34 local migration files: the 33-file observed baseline plus one SHA-pinned pending migration; no new migration is counted as applied remotely.
- `npm run db:review-plan` passes with 27 disposable local replay migrations and s…710 tokens truncated…MATED_TESTS_PASSED | Clean `npm ci`, then `npm run check`: 1,342 tests passed; imports, typecheck, lint, build and chunk budget passed. `npm run db:reconcile-manifest` passed. Browser learning E2E was attempted and BLOCKED: Playwright's pinned Chromium binary is absent; `/usr/bin/chromium` is a wrapper whose `/usr/lib/chromium/chromium` target is missing. |
| OpenAI and Stripe readiness | BLOCKED; NO LIVE CALLS | `npm run config:check` reports absent Supabase/OpenAI credentials and Stripe secret, webhook secret and price IDs; no secret values were printed. No provider calls or Stripe requests were made. Owner must configure preview-only keys and test-mode Stripe identifiers, then authorize bounded acceptance within a cost cap. |
| Staging and database tests | BLOCKED | `npm run db:review-plan` confirms a local-only plan with no plan issues, but 26 candidate migrations and seven exclusions do not establish remote history or replay safety. No staging migration, production mutation, account creation, deletion fixture, paid infrastructure or live payment was used. |

Production remains **NO-GO**. The local SQL catalog recipe is descriptive and read-only; its results are a dated snapshot and must be rerun on an owner-authorized isolated target before operational acceptance.

This file is the current execution index. It does not promote a feature to staging or production verified. The canonical feature-by-feature inventory is [PRODUCT_IMPLEMENTATION_TRACKER.md](PRODUCT_IMPLEMENTATION_TRACKER.md): it contains 77 individually numbered existing product modules, their implementation descriptions, tests and remaining acceptance. All 77 are currently marked **PARTIAL**. The route-level inventory and audit is [FULL_SITE_FUNCTIONAL_AUDIT.md](FULL_SITE_FUNCTIONAL_AUDIT.md). Preserve those detailed inventories rather than maintaining a second, divergent copy here.

## 28 November integration checkpoint

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| Current repository and deployment | VERIFIED | `main` is `20da2b2943479909de75c8b8ad5ccdd1fdfb31c3`. Vercel production deployment `dpl_B9dSu4itqxXuajZhHUjkWhxQEdEz` is READY and reports the same source SHA. This proves deployment identity, not end-to-end feature behavior. |
| PR #627 | INTEGRATED LOCALLY | Exact head `7c2243f56577ed7cff3a8525373389283b5427b6`; Build, EYLO Quality Gate and Product quality passed. Integration conflicts in `scientific-evaluation.mjs` and `ProjectDetail.jsx` were resolved by retaining both the existing evaluation panel and the new claim-level review. |
| PR #628 | INTEGRATED LOCALLY; EXACT-HEAD CI INCOMPLETE | Exact head `702ff379f7f262909651149cafd9adae57f1b256`; Product quality and Vercel preview checks passed, but Build and EYLO Quality Gate were not present on that exact head. Its grant changes overlapped #627, so the integration retains line-level provenance and adds the confirmed no-milestones/timeline rule, exact budget quote checks, and Markdown/DOCX enforcement. |
| PR #629 | INTEGRATED LOCALLY | Exact head `29c6dcb2155cddfded94ba8589b41ae702e94d70`; Build, EYLO Quality Gate and Product quality passed. Its manifest remains specifically a frozen historical record for #626, not evidence for this newer candidate. |
| Baseline local checks | PASS | `npm ci` installed 618 locked packages. `npm run check` passed on the unmodified `main`: imports, both TypeScript projects, ESLint, 1,326 tests and Vite build/bundle budget. This is local baseline evidence only. |
| Candidate local checks | PASS LOCALLY | On the integrated worktree, `npm run check` passed imports, both TypeScript projects, ESLint, all 1,340 tests and the production build/bundle budget. One merged grant-provenance fixture exposed missing fallback line numbers; validation now uses the same non-empty line positions as extraction. The check is local evidence, not exact-head hosted CI. |
| Release gate | NO-GO | The readiness gate requires exact-commit CI evidence and hosted staging, privacy, UX, operations, and human/legal acceptance. Local success does not satisfy those gates. |

No production settings, data, migrations, billing, credentials, or deployment were changed. No PR was merged to `main` by this checkpoint.

## 25 November research output execution

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| PR #604 review | REVIEWED; SYNCHRONIZED; still draft | Verified stale-history cancellation, transcript reset guards, UUID write receipts, safe tool errors, regression coverage, and the responsive EYRA entry point. Synchronized after PR #607 with current main `b5cbc7522a9bc1884138b6aa94e6ff26d549c1b7`; merge commit `76c10b18e37c246e4f1d4b3e32edb00de4cd2630`. Exact pre-sync head `7be312a40813c0b8ae6395cf69d328dc90638159` had successful Build, EYLO Quality Gate, and Product quality workflows; new synchronized-head results must be checked separately. No merge or deployment performed. |
| Evidence Matrix Studio | IMPLEMENTED LOCALLY | Project Evidence now supports an entered research question, real scholarly-index retrieval, adding source records to the private project Library, selecting only project-linked records, EYRA structured analysis of those records, editable AI draft fields kept separate from researcher notes, verified source links, CSV export, and explicit project save/reopen. Matrix JSON is written using the existing owner-scoped, version-checked Project API; this does not establish hosted RLS acceptance. |
| Scientific integrity and accessibility tests | PASS LOCALLY | New tests cover selected-source prompt scope, rejection of fabricated/duplicate/missing source IDs and malformed rows, citation/link provenance in CSV, and spreadsheet formula escaping. Source-level accessibility tests cover labels, status/error announcements, safe links, responsive classes, and native keyboard-operable controls. |
| `npm run check` | PASS LOCALLY | Imports, both TypeScript projects, ESLint, all Node tests, production build, and bundle budget passed for the local working tree. It is not hosted CI evidence. |
| Browser E2E | BLOCKED BY EXECUTION ENVIRONMENT | The learning-browser E2E now includes search → project link → EYRA analysis → editable matrix save/reopen → CSV export at a 390px viewport. It could not launch because Playwright's Chromium executable is missing. The fixture test is not a hosted-browser or two-user RLS result. |
| `npm run release:readiness` | NO-GO | Readiness checks remain blocked on exact-commit CI evidence and the hosted staging/privacy/UX/operations/owner-review evidence. This workflow is not release authorization. |

### Required release blockers

- Isolated Supabase staging and migration-history reconciliation.
- Auth, persistence, and two-user RLS verification on staging; local fixtures do not prove hosted authorization.
- Storage security and cross-user access verification.
- Authenticated real-provider EYRA acceptance and scientific review of generated analyses.
- Stripe test-mode billing lifecycle verification.
- Owner approval after reviewing exact-commit hosted evidence.

Production remains **NO-GO**. No live data, billing state, database, staging migration, or production deployment was changed in this execution.

## Current release decision

**NO-GO for commercial launch, private external pilots, live billing, or production schema changes.** The Vercel production deployment is READY and its source SHA matches the repository baseline, but a public read-only smoke request to scholarly discovery returned HTTP 429. Contact and billing are disabled. Staging identity, hosted two-account acceptance, migration-history reconciliation, and owner/legal review remain outstanding.

## This execution increment

| ID | Feature / outcome | State | Evidence and next action |
|---|---|---|---|
| P0-01 | Public production source provenance | PRODUCTION VERIFIED (metadata and public GET only) | Vercel returned READY deployment `dpl_Af3vmLQDRc8gHXs8D1EAVN6wmaqF` on `eyloai.vercel.app`, source SHA `c7b331454d54ca72486a799994c13ca7cbec4aeb`. Public `/release.json`, `/api/deployment-status`, and `/api/capabilities` each returned HTTP 200 and both manifests reported that SHA. This proves release identity, not private workflows. |
| P0-02 | Scholarly discovery smoke | FAILED on observed production request | Public `openalex_works` smoke query returned HTTP 429. The deployed endpoint response was not retained in the probe report, so the exact upstream/quota subcause is unconfirmed. The local proxy change in this branch now sanitizes provider failures and emits stable codes; deploy and repeat one controlled request after review. |
| P0-03 | Authentication, account isolation and private persistence | BLOCKED | No authorized staging URL or disposable signed-in browser state is configured. Run the documented two-account acceptance only against isolated staging. |
Warning: truncated output (original token count: 1515)
Total output lines: 40

| P0-04 | Migration history / database rollout | BLOCKED | `npm run db:review-plan` verified the local manifest (26 selected, 7 excluded, no local-plan issues) but reports remote history unverified and legacy timestamp risks. Reconcile hosted history and schema with the owner; do not apply SQL. |
| P0-05 | EYRA live generation and scientific quality | PARTIAL / NOT STAGING VERIFIED | Public capability reports `ai: true`, which is configuration evidence only. No authenticated provider completion, claim-source review, or durable action was executed. |
| P0-06 | Production security settings | BLOCKED | The latest hosted review records leaked-password protection disabled. It requires a Supabase administrator change and Security Advisor recheck. No production Auth setting was modified. |
| P0-07 | Release governance | BLOCKED | The latest hosted review records `main` unprotected. This GitHub integration returned 403 for the branch-protection endpoint, so current rules could not be independently re-read here. An owner must configure required checks/review and verify enforcement. |
| P1-01 | Provider failure handling | IMPLEMENTED LOCALLY | `api/discovery.js` now returns generic, uncached provider errors with stable codes and a bounded numeric `Retry-After`, rather than relaying untrusted provider error bodies. Regression tests cover redaction and 429 behavior. Not deployed. |
| P1-02 | Public release probe diagnostics | IMPLEMENTED LOCALLY | `src/lib/deployment-probe.mjs` recognizes safe source error codes, including provider rate limiting, without retaining raw response bodies. Not deployed. |
| P1-03 | Full local code quality | LOCALLY VERIFIED | `npm run check` passed after the changes: import check, both TypeScript projects, ESLint, all Node tests, Vite production build and bundle budget. The build emits existing large-chunk and mixed dynamic/static Supabase import warnings; it remains under the configured regression ceiling. |
| P1-04 | Browser acceptance | BLOCKED BY EXECUTION ENVIRONMENT | `test:e2e:ux` requires `EYLO_E2E_BASE_URL` and an authorized `EYLO_E2E_STORAGE_STATE`. The landing and discovery-gateway tests could not find the Playwright Chromium executable. Careers could not launch `/usr/bin/chromium` because the sandbox denies its process socket (`Operation not permitted`). Product browser E2E also lacked Playwright Chromium. These are not product test passes or product failures. |
| P2-01 | Local deployment configuration | BLOCKED / NOT CONFIGURED IN THIS WORKSPACE | `npm run config:check` reported the Supabase server keys, OpenAI, Resend and Stripe environment settings absent. This is a local environment diagnostic; no secret values were read or changed. |
| P2-02 | Billing/contact operations | DISABLED | Public capabilities report `contact: false` and `billing: false`. Live payment or contact delivery was not attempted. |

## Feature inventory and integration map

The 77 product rows in `PRODUCT_IMPLEMENTATION_TRACKER.md` remain the p…15 tokens truncated…ifacts are the source inventories for the other requested system classes:

| Inventory | Source of truth | Current verification boundary |
|---|---|---|
| Frontend routes and screens | `src/App.jsx`, `docs/FULL_SITE_FUNCTIONAL_AUDIT.md`, `docs/eylo-2030-screen-inventory.md` | Static route/source inspection; authenticated browser acceptance incomplete |
| Components and interactive workflows | `src/components/`, `src/pages/`, product rows in `docs/PRODUCT_IMPLEMENTATION_TRACKER.md` | Source and fixture tests; no full control-by-control hosted acceptance |
| API endpoints and server services | `api/`, `server/`, `supabase/functions/` | Unit/API fixture coverage in `tests/`; hosted provider/auth behavior partial |
| Tables, migrations and policies | `supabase/migrations/`, `docs/PRODUCTION_RLS_VERIFICATION_CHECKLIST.md`, `docs/EYRA_HOSTED_SCHEMA_PREFLIGHT.md` | Local SQL review and fixtures; hosted schema history and two-account acceptance blocked |
| External providers and AI tools | `api/discovery.js`, `api/eyra.js`, `src/lib/product-registry.mjs`, `docs/EYRA_TOOL_REGISTRY.md` | Local contract tests; real provider reliability and authenticated EYRA completion unverified |
| Billing, flags and environment dependencies | `api/billing.js`, `api/stripe-webhook.js`, `server/capabilities.js`, `.env.example` | Local gate tests; live Stripe remains disabled and staging credentials absent |
| CI/CD and deployments | `.github/workflows/`, `vercel.json`, Vercel deployment metadata | Local `npm run check` passed; production SHA confirmed; branch rules and hosted functional behavior remain open |

For the detailed lifecycle dependency map and safety boundaries, reuse [INTEGRATED_EYLO_EYRA_AUDIT_2026-11-18.md](INTEGRATED_EYLO_EYRA_AUDIT_2026-11-18.md), [PRIVACY_DATA_FLOW.md](PRIVACY_DATA_FLOW.md), [EYRA_AGENT_ARCHITECTURE.md](EYRA_AGENT_ARCHITECTURE.md), and [EYRA_ACTION_PERMISSION_MATRIX.md](EYRA_ACTION_PERMISSION_MATRIX.md).

## Verification record

| Check | Result | Notes |
|---|---|---|
| `npm ci` | PASS | Installed locked dependencies; no tracked lockfile change. |
| `npm run check` (baseline) | PASS | 1,220 tests passed before this increment. |
| `npm run check` (after changes) | PASS | Includes the new regression test; no failing test, typecheck, lint or build step. |
| `npm run db:review-plan` | PASS, local-only | Local migration plan is internally consistent; not a remote migration authorization. |
| `npm run release:readiness` | NO-GO | Evidence file does not establish current-commit staging, privacy, UX, operations or legal acceptance. |
| `npm run release:probe` | PROBE FAILED | Provenance passed; discovery returned HTTP 429; contact and billing configuration are false. Probe is read-only except for one normal discovery-quota request. |
| `npm run config:check` | CONFIGURATION INCOMPLETE | Workspace has no service credentials. |
| Browser E2E | BLOCKED | Missing authorized storage state and unavailable/blocked browser runtime as detailed above. |

## Existing report equivalents

Do not duplicate these reports under new names. They remain the detailed audits for the corresponding areas:

- Architecture: [INTEGRATED_EYLO_EYRA_AUDIT_2026-11-18.md](INTEGRATED_EYLO_EYRA_AUDIT_2026-11-18.md), [EYRA_AGENT_ARCHITECTURE.md](EYRA_AGENT_ARCHITECTURE.md)
- Feature verification: [FULL_SITE_FUNCTIONAL_AUDIT.md](FULL_SITE_FUNCTIONAL_AUDIT.md), [PRODUCT_IMPLEMENTATION_TRACKER.md](PRODUCT_IMPLEMENTATION_TRACKER.md)
- EYRA verification: [EYRA_PRODUCT_VERIFICATION_REPORT.md](EYRA_PRODUCT_VERIFICATION_REPORT.md), [EYRA_2030_EVIDENCE_RELEASE_GATE.md](EYRA_2030_EVIDENCE_RELEASE_GATE.md)
- Security: [AUTHENTICATION_SECURITY_AUDIT.md](AUTHENTICATION_SECURITY_AUDIT.md), [PRODUCTION_RLS_VERIFICATION_CHECKLIST.md](PRODUCTION_RLS_VERIFICATION_CHECKLIST.md)
- Database: [LEGACY_SCHEMA_REPAIR.md](LEGACY_SCHEMA_REPAIR.md), [EYRA_HOSTED_SCHEMA_PREFLIGHT.md](EYRA_HOSTED_SCHEMA_PREFLIGHT.md)
- Scientific evaluation: [DISCOVERY_EVALUATION.md](DISCOVERY_EVALUATION.md), [quality/eylo-scientific-production-audit.md](quality/eylo-scientific-production-audit.md)
- Billing: [LAUNCH_READINESS_GATE.md](LAUNCH_READINESS_GATE.md), `api/billing.js` and its sandbox tests
- UX/accessibility: [PRODUCT_UX_AUDIT.md](PRODUCT_UX_AUDIT.md), [eylo-2030-usability-protocol.md](eylo-2030-usability-protocol.md)
- Operations/release: [EYLO_HOSTED_GATE_REVIEW_2026-11-21.md](EYLO_HOSTED_GATE_REVIEW_2026-11-21.md), [LAUNCH_READINESS_GATE.md](LAUNCH_READINESS_GATE.md)
- Company readiness: [EYLO_COMPANY_READINESS_2026-11-21.md](EYLO_COMPANY_READINESS_2026-11-21.md), [RESEARCH_VALIDATION_AND_PILOT.md](RESEARCH_VALIDATION_AND_PILOT.md)

## Next tasks

1. Review and merge the local provider-error hardening through the repository's normal PR checks.
2. Deploy that reviewed commit only through the existing release process; rerun the public probe once and retain the safe source code/status.
3. Obtain isolated staging Supabase identity, two disposable accounts, and an authorized browser storage state; execute auth, data isolation, Library, Project, EYRA, file, mobile and recovery workflows.
4. Reconcile remote migration versions against reviewed SQL and actual schema without changing production history.
5. Have the Supabase owner enable leaked-password protection, then retest Auth and Security Advisor.
6. Have the repository owner enforce main branch review/check rules and confirm the rule blocks an intentionally failing PR.
7. Keep contact, live payments, external pilot, and schema rollout disabled until their existing owner/legal gates pass.


## 28 November follow-up — grant plan provenance and exact-head acceptance

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| Current main and branch preservation | VERIFIED | Latest main advanced to `875594a1f1bfde180c8a59585eb8d9eb74bc8a7b` when repository owner merged PR #644 as `18690141dcf15a77634e490f663492a6d564c8e9`; this agent did not merge it. PRs #643, #645 and #646 were closed as superseded. The grant safeguards and sanitized recovery additions are preserved on the single open follow-up PR #649. The reported short local SHA `7cfa6368` could not be fetched; `9b284b7a` remains represented in tracker history and its parent integration in PR #642 is on main. |
| Grant research-plan handoff | INTEGRATED; EXACT-HEAD CHECK RUNNING | PR #646 commit `df4e02598ea41f1950eed8f376cd721caf4351a8` carries the canonical `open_questions`, bounded legacy fallback, whitelisted fields, explicit untrusted-plan instruction, and citation-ID restriction to confirmed selected scholarly records. Local focused grant tests passed 16/16; exact PR checks for this integration are pending. |
| Latest recovery PR | OPEN / DRAFT — #649 | One follow-up branch carries the sanitized preflight/recovery additions and PR #643 grant-context/citation safeguards. The focused grant regression file passed locally (16/16); new exact-head Actions are pending. |
| Build, Quality Gate and Product Quality | PASS | Exact-head Build `46176736611`, EYLO Quality Gate `46176736656`, and Product Quality `46176736634` all completed successfully on PR #643 head `c1fbfd15c509a5f7bf91f6cf2d184a43440c7795`. Product Quality's browser/product steps all passed. The change adds no SQL, so no separate migration-workflow run was triggered. No shell execution environment was available for local tests. |
| Vercel preview | BLOCKED BY FREE DAILY BUILD LIMIT | No preview deployment exists for the exact PR #643 head. Vercel returned the `api-deployments-free-per-day` limit; no retry, quota bypass, plan change or purchase was attempted. |
| Production scholarly discovery 503 | ROOT CAUSE CONFIRMED; LIVE SERVICE UNREPAIRED | Read-only production catalog/log evidence recorded above shows the coordination-cache RPCs and three tables are absent; `read_scholarly_provider_cache` returns 404 before any index provider request. Migration `20261128145000_scholarly_provider_coordination.sql` exists in main and passed disposable local replay, but is absent from production migration history and is non-idempotent. Reconcile isolated schema/history/backup and stage the migration before seeking separate production authorization; keep quota enforcement fail-closed. |
| Hosted acceptance and release | BLOCKED / NO-GO | Disposable Supabase and CI/browser checks do not establish hosted Auth, provider, EYRA, Storage, export, deletion, backup/restore, or production acceptance. No hosted or production migration/deployment, live billing, or private pilot was performed. |

## Scholarly coordination recovery — sanitized public status

Warning: truncated output (original token count: 2098)
Total output lines: 40

| Checkpoint | Status | Evidence and limit |
|---|---|---|
| Public recovery package | IMPLEMENTED | Contains only the reviewed migration fingerprint, generic read-only catalog preflight, synthetic database tests, loopback-only Supabase acceptance, and generic recovery gates. It excludes production project/deployment identifiers, runtime telemetry, credentials, and user data. |
| Exact migration replay | PASS — EXACT CODE HEAD `a6ce9766a362340a05bebbb3dc8374236d6ae8bc` | Build, EYLO Quality Gate, Product Quality, and EYRA disposable PostgreSQL/Supabase workflow all passed. The unlinked local stack verified the source fingerprint, preflighted the absent version, applied only the exact migration transactionally, reconciled that version locally, and passed the final read-only catalog/security preflight. |
| Transaction interruption and recovery | PASS — DISPOSABLE POSTGRESQL AND SUPABASE | Injected failures rolled back schema objects and migration history; no partial install remained. Custom-format PostgreSQL backup/restore and a separate synthetic coordination-data dump/truncate/restore both passed, with restored cache and lease behavior verified. This does not establish production backup recoverability. |
| Authorization and coordination behavior | PASS — SYNTHETIC FIXTURES | RLS and no direct table grants, exact SECURITY DEFINER RPC signatures, service-role-only RPC execution, anon/authenticated denial, cache expiry, lease deduplication, 8-request/2-slot concurrency, pacing, 429 and 5xx cooldown recovery, and shared quota boundaries passed. No scholarly provider was called. The full local Auth, PostgREST, Storage, export, and account-deletion acceptance also passed. |
| Hosted and production acceptance | NOT RUN | No hosted database change or live scholarly request was performed. Production DDL remains blocked pending isolated staging validation, verified recovery evidence, and separate owner approval. |
| Separate application-schema reconciliation | OPEN | Historical application tables are handled in a separate dependency/history review. This package does not replay the full migration directory against a hosted target. |

## 29 November continuation — PR #649 local verification

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| Exact reviewed source | VERIFIED | Clean local checkout of PR #649 head `2bf47fea8bbdd25f3270c8f615cefadf83750312`; no production or unrelated repository was accessed. |
| Dependency installation and code quality | PASS LOCALLY | `npm ci` installed the 618 locked packages. `npm run check` passed imports, both TypeScript projects, ESLint, all 1,365 Node tests, production build and configured JavaScript chunk ceiling. Build emitted advisory warnings for large optional chunks and mixed static/dynamic imports; the configured regression ceiling passed. This is local evidence, not a GitHub Actions run. |
| Migration manifest | PASS LOCALLY | `npm run db:reconcile-manifest` verified 40 local migration files an…598 tokens truncated… #649; ADDED TO CANDIDATE | Source commit `25b6a9b42cf13409e884f1d17ee0fcaac71a6f57` was only on the post-merge provider-boundary branch and was not an ancestor of main or PR #649. Cherry-picked as `21df1a5a68c3cedbccd27fb2c4a3bee0014ab60e`; explicit `failed` and `needs_review` states now remain distinct from unknown/pending, and untrusted upstream error text remains excluded. |
| PR #649 source update | PUSHED BY FAST-FORWARD | The connected GitHub API advanced the PR branch from `c1d539b904f10a2132c07f93a2589c0e95fecd5c` to source commit `c3be5fef41e88c775d2f7503be3ab6b23f332721`; both source/test blobs match the locally tested files. No force update was used. |
| EYRA action outcome tests | PASS LOCALLY | `node --test tests/eyra-tool-outcome.test.mjs`: 5/5 passed, including receipt-less failed/uncertain writes and private upstream error redaction. |
| Full code check | PASS LOCALLY | On candidate `21df1a5a68c3cedbccd27fb2c4a3bee0014ab60e`, `npm ci` installed 618 locked packages and `npm run check` passed imports, both TypeScript projects, ESLint, all 1,366 Node tests, Vite production build and configured chunk ceiling. Existing optional-chunk, mixed-import and npm environment warnings remain; this is local evidence, not exact-head hosted CI or browser acceptance. |
| Migration reconciliation manifest | PASS LOCALLY | `npm run db:reconcile-manifest`: 40 local migration files, seven local pending migrations, 19 prior fingerprints checked (18 exact matches, one recorded divergence). |
| Local migration plan | PASS LOCALLY; REMOTE BLOCKED | `npm run db:review-plan`: 34 selected, six excluded, no local-plan issues. Remote application remains unauthorized and history unverified; four legacy timestamp/history hazards remain. No migration was applied. |
| Recovery migration fingerprint | VERIFIED | `supabase/migrations/20261128145000_scholarly_provider_coordination.sql` SHA-256 is `aefd33f4589ec8201245e95611e11294de455cc745c6f082b2687c5166e69d53`. This records the committed bytes; it does not authorize production replay. |
| Release readiness | NO-GO | `npm run release:readiness` evaluated candidate `21df1a5a68c3cedbccd27fb2c4a3bee0014ab60e`, returned `production_authorized=false`, and exited nonzero because required exact CI evidence, hosted staging/Auth/RLS, privacy, operations, human science/legal review and pilot evidence are absent. |
| Exact-head hosted checks | PENDING | The local continuation has not yet been accepted by GitHub Actions or a hosted preview. Disposable recovery evidence from earlier heads is not reattributed to this candidate. |

No production migration/history write, hosted data write, production deployment, live provider request, billing action, main merge, or real-user pilot occurred. Full backup/restore proof for the intended production project and separate production authorization remain required before recovery. The staging capacity, protected credentials, and owner/legal approvals recorded above remain external blockers.
Warning: truncated output (original token count: 2278)
Total output lines: 40


## 29 November implementation continuation — conflict resolution and schema validation

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| PR #649 conflict resolution | RESOLVED IN LOCAL CANDIDATE | Combined current main `875594a1f1bfde180c8a59585eb8d9eb74bc8a7b` with the PR branch through source update `c3be5fef41e88c775d2f7503be3ab6b23f332721` and tracker update `aca4eec353bee20c9787000a89526661815e1b2f`. Kept main's latest EYRA corrections and workflow/runbook, the branch's recovery safeguards, and the intervening EYRA outcome fix. |
| EYRA schema contract | IMPLEMENTED | The response-schema boundary rejects unsupported keywords/types, missing types, malformed enum/bounds, inconsistent `required` fields, and unsafe `additionalProperties` rather than silently weakening constraints before the OpenAI request. |
| Recovery acceptance checks | IMPLEMENTED | Disposable migration preparation preserves exact version `20261128145000` and chronological order in normal replay, and omits it in deferred mode. PostgreSQL acceptance cross-checks the recovery manifest SHA/version against the local migration plan and requires `production_ddl_authorized=false`. |
| Focused regression coverage | PASS | EYRA provider-schema, discovery cancellation and action-outcome suites passed 14/14 tests. |
| Full local quality | PASS | `npm run check` passed after merging the latest branch code and schema changes: imports, both TypeScript projects, ESLint, all Node tests, production build and chunk ceiling. Vite reported existing optional chunk-size and mixed-import advisories; the configured ceiling passed. |
| Migration review | PASS LOCALLY; REMOTE BLOCKED | Manifest reconciliation validated 40 local files and 19 prior fingerprints (18 exact, one known divergence). The local migration plan selected 34 and excluded six without plan errors; four legacy history hazards remain and remote application/history are unverified. |
| Current-head CI | AWAITING BRANCH UPDATE | The conflict-resolved PR diff changes `scripts/integration/test-local-postgres.py`, which is included in the schema workflow's pull-request path filter. The next normal PR synchronization is the supported CI trigger; no manual rerun/dispatch or quota bypass is used. |
| Hosted recovery and release | NO-GO | Docker/Supabase CLI are unavailable in this workspace, so the full disposable replay must run in the existing GitHub-hosted workflow. No hosted database, production migration/deployment, live billing, provider request, or data write occurred. |

## 29 November continuation — current PR head and repository review checkpoint

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| Current main | VERIFIED | `main` is `875594a1f1bfde180c8a59585eb8d9eb74bc8a7b`. The previously reported PR #644/#647/#648 merges remain in its history. |
| PR #649 consolidation | OPEN / DRAFT; CURRENT MAIN BASE | PR #649 is mergeable and based on current main. Its current head is `4980c53305ba509f272e25439d082c0a…778 tokens truncated… JWT-like assignments and PEM private-key headers. No matches. This is a targeted pattern scan, not a dedicated credential scanner or proof that no historical secret exists. |
| Browser / production acceptance | PARTIAL / BLOCKED | Production landing page was read-only inspected at desktop width with no horizontal overflow observed. Authenticated workflows were not tested. Local Playwright was blocked by missing Chromium and the official browser download returned HTTP 403. |
| Release readiness | NO-GO | Current local readiness output has `production_authorized=false`. Hosted staging, full production-project backup/restore verification, Auth/RLS two-account isolation, file/export/deletion acceptance, real-source scientific validation, legal/privacy review, billing lifecycle, and researcher pilot evidence remain unverified or externally blocked. |

No production migration, production data write, production deployment, live billing, main merge, force-push, or unrelated `job` project operation occurred. Product-wide completion and commercial readiness are not established.

## 29 November continuation — application code and exact-head acceptance

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| PR #649 current branch | OPEN / DRAFT; MERGEABLE | Current branch checkpoint `e160a50a39fa2483f30020a81873428ff292349b` includes workspace coverage, the Daily Mission retry/privacy fix, and the restored full tracker. The source branch remains based on main; no merge was performed. The source branch remains based on main; no merge was performed. |
| EYRA partial workspace grounding | IMPLEMENTED; EXACT-HEAD CHECKS PASS | Commit `4980c53305ba509f272e25439d082c0a1e6aa625` adds known-source coverage warnings to prompt context and tells EYRA not to treat failed reads as empty researcher data. Build `46243638491`, Quality Gate `46243638489`, Product Quality `46243638480`, and disposable PostgreSQL/Supabase `46243638444` all passed on that exact commit. Product Quality passed EYRA stream/auth, Library and exports, timer/quiz/learning, remaining 22 workflows, landing, discovery, partial-source, credentials, and relevance checks. |
| Daily Mission reliability | IMPLEMENTED; EXACT-HEAD CHECKS PASS | Commit `e160a50a39fa2483f30020a81873428ff292349b` adds retry/error recovery, stale-request protection, owner/date-scoped completion, bounded storage parsing and accessible controls. Exact-head Build `46244609765`, Quality Gate `46244609750`, Product Quality `46244609742`, and disposable Supabase `46244609743` all passed. Full local `npm run check` passed with 1,377 Node tests. |
| EYRA mission-output contract | IMPLEMENTED LOCALLY; EXACT-HEAD CI PENDING | New validation rejects malformed mission shapes, unsupported action types, invalid durations and overlong text before cache or UI success; unexpected model fields are omitted. Focused contract tests passed 3/3; full local check passed with 1,380 Node tests. This change awaits the next normal PR Actions run. |
Warning: truncated output (original token count: 1524)
Total output lines: 40

| Security and release boundary | PRESERVED; PRODUCTION NO-GO | No production migration/history/data write, deployment, live billing, provider request, main merge, force-push, or unrelated `job` project operation was performed. Hosted staging, production backup/restore, human scientific evaluation, privacy/operations evidence and actual researcher pilot remain external acceptance blockers. |


## 29 November implementation — literature review export safety

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| Literature Review Markdown export | IMPLEMENTED | Escapes provider/EYRA-controlled prose, headings, questions and citation labels so metadata cannot inject raw HTML or Markdown links. Export links use the shared validated HTTPS/DOI URL helper. |
| Regression coverage | PASS LOCALLY | `node --test tests/literature-review-builder.test.mjs`: 8/8 passed, including malicious provider metadata, HTML, JavaScript-link and citation-label cases. |
| Repository checks | PASS LOCALLY | `npm run check`: imports, both TypeScript projects, ESLint, all 1,378 Node tests, production build and configured chunk ceiling passed. Existing Vite chunk-size/mixed-import advisories remain. |
| Acceptance boundary | PARTIAL | This fixes exported Markdown injection and source-link formatting only. PDF/DOCX export fidelity, hosted review persistence, independent scientific review and researcher acceptance remain incomplete. |

## 29 November implementation — Library paging and export safety

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| Literature Review Markdown export | IMPLEMENTED | Provider/EYRA-controlled prose, headings, questions and citation labels are escaped to prevent raw HTML or injected Markdown links. Source links use the shared validated HTTPS/DOI helper. |
| Research Library pagination | IMPLEMENTED LOCALLY | Paper, researcher and opportunity collections now use owner-scoped 100-record pages, database-side project filters, verified project ownership, per-collection retry/error states, duplicate-safe append and explicit search/export coverage messaging. Older pages advance with stable, bounded offsets. The project picker remains capped at 1,000 records. |
| Focused regressions | PASS LOCALLY | Literature Review export tests: 8/8. Library view/paging tests: 9/9, including scoped page requests and ownership rechecks. |
| Full repository checks | PASS LOCALLY | `npm run check` passed imports, both TypeScript projects, ESLint, 1,382 Node tests, production build and configured chunk ceiling. Existing Vite chunk-size/mixed-import advisories remain. |
| PR #649 exact-head checks before this increment | PARTIAL PASS | At `e86e4ad16c4f1835dbcf5b2513d358b89f766dc`, Build `46245892887`, EYLO Quality Gate `46245892866`, disposable schema preflight `46245892858`, and Vercel passed. Product Quality `46245892855` was still running at checkpoint time. |
| Acceptance boundary | PARTIAL | No >1,000-record hosted Library or two-account acceptance w…24 tokens truncated…searcher acceptance remain incomplete. |

## 29 November continuation — EYRA cache isolation and current Library work

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| EYRA volatile cache ownership and growth | IMPLEMENTED ON PR BRANCH | At head `f6383dddc1290171f4742758c74101b0f5539a4c`, monitor, analysis and Daily Mission caches clear on observed auth failure/account change, cap retained entries, and reject late results after account changes. Keys remain owner/day/input scoped; private context is not persisted. |
| Cache regression coverage | PASS LOCALLY; HOSTED ACCEPTANCE PENDING | `tests/eyra-cache-key.test.mjs` covers account-switch clearing, auth-unavailable clearing, recency replacement, bounded eviction, limit validation and owner/context/day isolation. |
| Library and export implementation | IMPLEMENTED LOCALLY; PUSH PENDING | Library pages papers, researchers and opportunities with owner-scoped 100-record requests, database-side project filters, per-page project verification, stale-request guards, duplicate-safe append, retry states, and explicit search/export coverage. Literature Review Markdown escapes untrusted content and validates outbound source links. |
| Full repository checks on cache-hardening base plus current changes | PASS LOCALLY | `npm run check` passed import resolution, both TypeScript projects, ESLint, 1,386 Node tests, production build and the 683.6 KiB configured chunk ceiling. Existing large-chunk and mixed-import advisories remain non-fatal. |
| Product acceptance boundary | PARTIAL | Hosted >1,000-record paging, concurrent row-change consistency and two-account isolation remain untested. The project picker remains capped at 1,000. PDF/DOCX fidelity, hosted review persistence, scientific human review and researcher acceptance remain incomplete. |

## 29 November continuation — exact-head Library acceptance repair

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| PR #649 exact head before repair | FAILED CHECK INVESTIGATED | Build `46246943165`, Quality Gate `46246943121`, Vercel, and disposable PostgreSQL/Supabase acceptance `46246943199` passed. Product Quality `46246943178` failed at the Library browser assertion: it still expected the former 1,000-record load after the implementation moved to 100-record pages. |
| Library browser fixture | IMPLEMENTED LOCALLY | The isolated PostgREST fixture now honors the actual `offset`/`limit` query parameters (and Range headers when present); its status assertions include the UI's “so far” partial-coverage wording. A browser step reloads the full Library and asserts that “Load older papers” requests offset 100 through 200 and appends the next page. |
| Local browser verification | BLOCKED | This workspace has no usable Playwright Chromium binary: the installed `/usr/bin/chromium` wrapper points to a missing `/usr/lib/chromium/chromium`. Exact browser retest must run in the existing GitHub Product Quality job. No paid service was added. |
Warning: truncated output (original token count: 1584)
Total output lines: 40

| Release boundary | NO-GO | This fixture-backed browser check does not prove hosted RLS, cross-account isolation, >1,000-record hosted consistency, production backup/restore, human scientific quality or researcher acceptance. |

## 29 November implementation — active project missions

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| Active For You project-mission workflow | IMPLEMENTED LOCALLY | The live `ForYou` route passes the authenticated profile owner to EYRA task generation. Output and cache require four or five bounded, typed tasks; generation is owner-gated, stale responses are ignored, service failures have a retry path, and unavailable storage degrades to in-session progress. |
| Progress correctness and account isolation | IMPLEMENTED LOCALLY | Completion flags use owner/date scope plus a compact task-content fingerprint; task text is not stored in the key. Component state is keyed to the active owner/date namespace so another account's flags are not rendered while the workspace changes. |
| Focused regression coverage | PASS LOCALLY | 11/11 focused tests cover owner/project/date isolation, content-key privacy, malformed generation/cache data, bounded progress flags, live route owner binding, stale requests, retry errors, and account-scoped UI state. |
| Full check | PASS AFTER LATEST OWNER REBASE | `npm run check` exited successfully on the reconciled tree containing the owner’s Library Range-aware browser acceptance commits and this mission workflow: 1,396 Node tests, import resolution, both TypeScript projects, ESLint, production build, and configured chunk ceiling. Existing Vite chunk-size/mixed-import advisories remain. |
| Exact-head CI | BASE BUILD, QUALITY, AND DISPOSABLE ACCEPTANCE PASS; PRODUCT QUALITY RUNNING | Product Quality `46246943178` failed on the old Library pagination assertion. Owner commits `3e6da53`, `dac7bcc`, `fc808e6`, and `0899bb6` now cover request offsets, actual PostgREST range semantics, and partial-coverage wording. On base `0899bb6`, Build `46247915917`, Quality Gate `46247915943`, and the full disposable Supabase/PostgreSQL acceptance `46247915916` passed. Product Quality `46247915909` passed browser auth and the repaired Library flow; timer/quiz/learning and remaining product checks were still running. The next implementation head still needs its own full run. |

## 29 November implementation — Literature Review DOCX export

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| Editable Literature Review export | IMPLEMENTED LOCALLY | Added a real `.docx` export with research question and scope, protocol sections, linked claim labels, bibliography, Greek text support, and researcher-review caveats. Export content is bounded; invalid DOI text and unsupported source URLs are omitted. |
| DOCX package checks | PASS LOCALLY | The focused test unpacks generated Office documents to check package entries, Greek prose, citations, content bounds, unsafe-link rejection, and the actual…84 tokens truncated…d `npm run check` with 1,396 Node tests and generated DOCX package checks. `node --check tests/e2e-library-context.mjs` passed after the subsequent `0899bb6` fixture adjustment. Publish the implementation and review exact-head Actions. PDF export fidelity and hosted review acceptance remain incomplete. |

## 29 November continuation — Daily Mission account-switch boundary

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| Private paper context ownership | REPAIRED LOCALLY | Daily Mission source retrieval now passes the authenticated `ownerId` to the owner-checked entity API. A generation guard stops before the model call if the owner/project request becomes stale while papers load. |
| In-flight model request | REPAIRED LOCALLY | Owner/project effect cleanup aborts the active EYRA request through its supported `AbortSignal`; stale results cannot be cached or shown. |
| Regression coverage | PASS LOCALLY | `tests/daily-missions-integration.test.mjs` now asserts owner-scoped source reads, signal propagation/cancellation, and a generation check before invoking EYRA. Focused mission tests passed (7/7); after combining this account-switch repair with Literature Review PDF, `npm run check` passed across 1,399 Node tests, both TypeScript projects, ESLint, production build and the configured chunk ceiling. |
| Release boundary | PRESERVED | This change only guards private context and in-memory/UI request lifecycle. No production data or deployment operation occurred. |
## 29 November implementation — Unicode Literature Review PDF export

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| Editable Literature Review PDF | IMPLEMENTED LOCALLY | Added real paginated PDF output with embedded Liberation Sans Unicode fonts from the existing PDF.js dependency, preserving Greek text without remote font requests. Includes question, researcher-defined scope, section claims, claim source labels, bounded bibliography, caveats, and page numbering. Invalid DOI text and unsafe URLs are omitted. |
| PDF and DOCX export controls | IMPLEMENTED LOCALLY | The review workspace now offers actionable Markdown, DOCX, and PDF downloads with one shared busy state and explicit errors when local document/font generation fails. |
| Export regression coverage | PASS LOCALLY | Focused DOCX/PDF suite: 6/6. PDF output is parsed with PDF.js to verify valid pagination, embedded Greek, source traceability, bounded content, omitted unsafe links, page numbering, and missing-font failure behavior. ESLint passed on changed source/tests. |
| Full repository validation | PASS LOCALLY | `npm run check` passed on the PDF implementation: imports, both TypeScript projects, ESLint, all 1,399 Node tests, production build, and the configured 683.6 KiB chunk ceiling. The new lazy PDF generation chunk is 374.9 KiB minified / 122.4 KiB gzip; Vite's pre-existing mixed-import and large-chunk advisories remain non-fatal. |

## 29 November implementation — Community feed pagination

| Checkpoint | Result | Evidence and limit |
|---|---|---|
| Community post retrieval | IMPLEMENTED LOCALLY | Replaced the one-shot 1,000-row community query with an initial 50-post page and an explicit “Load older posts” action. Appended pages retain the owner/session guard and report exhaustion; normal post creation and reply workflows reload the first page. |
| Peer-review note access | TIGHTENED LOCALLY | Peer-review note options now pass the active owner ID into the entity repository's account-switch guard, alongside database RLS. |
| Regression coverage | PASS LOCALLY | `tests/collaboration-account-boundary.test.mjs`: 4/4; asserts workspace account binding, pre-read owner validation, bounded feed pages and owner-checked peer-review notes. ESLint and `git diff --check` passed. |
| Full repository validation | PASS LOCALLY | `npm run check` passed on main `d9375453b4d4780aa1bdfa234642a708f7046e24` plus these collaboration changes: 1,401 Node tests, imports, both TypeScript projects, ESLint, production build and 683.6 KiB chunk ceiling. Existing Vite large-chunk/mixed-import notices remain. |
| Current platform verification | CI PASS; VERCEL PREVIEW BLOCKED BY FREE QUOTA | PR #649 was merged by the repository owner as `d9375453b4d4780aa1bdfa234642a708f7046e24`. Its exact `ebd9e0608f25ffb83cfdce0ab7e45eb69245a52d` Build, Quality Gate, disposable PostgreSQL/Supabase, Product Quality and Vercel checks passed. PR #650 exact head `d808aca0bdf83872343875ff28858b5bc4ccd6d2`: Build `46250944246`, Quality Gate `46250944217`, and Product Quality `46250944174` all passed; Product Quality included auth, EYRA stream, Library, timer/quiz/learning, 22 product workflows, landing, discovery error attribution, greeting, partial-source, service-credential and relevance checks. Vercel reported `api-deployments-free-per-day` (>100 deployments in one day); no retry, quota bypass, plan change or purchase was attempted. Owner review remains pending. |
| Release boundary | PRESERVED | No production migration/data write, deployment, live billing, merge, or force-push was performed by this change. |

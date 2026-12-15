# EYLO product verification · 14 December 2026

**NO-GO.** Base `8c1e5d0fc38f2a60e3a72582a438529b97f02b80`. All 77 products remain partial. Each row compares the candidate matrix with local files, literal App routes and read-only public schema metadata from the intended EYLO project.

Source and API counts indicate files present. Route counts include exact literal path matches only. Aliases, nested paths and embedded tools require manual review. Tests count files included by the Node test glob, excluding SQL and browser suites. Database matches require an exact public table name, RLS enabled and at least one policy. A missing match may indicate a view, alias or schema drift. These checks do not establish policy correctness, runtime coverage, persistence or acceptance. A dash means no mapping.

| ID | Product | Source | Routes | API | Node tests | DB | Unmatched mapped entities | Outstanding acceptance from matrix |
|---:|---|---:|---:|---:|---:|---:|---|---|
| 1 | EYLO Life | 5/5 | 3/3 | — | 2/2 | 2/2 | — | Full recurrence/goals/habits acceptance, hosted cross-account persistence and representative user workflows. |
| 2 | EYLO Calendar | 2/2 | 1/1 | — | 1/1 | 1/1 | — | Hosted timezone/DST acceptance, reminder delivery, external calendar synchronization and full product acceptance. |
| 3 | EYLO Notes | 2/2 | 1/1 | — | 1/1 | 2/2 | — | Hosted persistence/version restoration/conflict acceptance and complete Notes product criteria. |
| 4 | EYLO Spaces | 4/4 | 3/3 | — | 2/4 | 1/1 | — | Shared/team spaces and hierarchical permissions. |
| 5 | EYLO Memory | 4/4 | 2/2 | — | 2/4 | 3/3 | — | Semantic retrieval, full-source pagination and independent relevance acceptance. |
| 6 | EYLO Notifications | 11/11 | 2/2 | 1/1 | 4/5 | 2/2 | — | PARTIAL: category preference behavior passes local unit coverage and all 1,983 repository tests/build checks. Pending local changes win over stale account reads; later profile edits preserve notification settings. An authenticated browser fixture exercises profile persistence, but its browser execution is unavailable in this workspace; exact-head CI, live RLS, scheduled production behavior and hosted acceptance remain unverified. |
| 7 | EYLO Personal Dashboard | 2/2 | 2/2 | — | 1/1 | 6/6 | — | PARTIAL: PARTIAL in main after #396: real authorized project, note, task, calendar, study, saved research, and activity sources with retry/empty states. Next: staging authorization checks, mobile/visual review, and source-level user acceptance. |
| 8 | EYLO Learn | 2/2 | 1/1 | 1/1 | 1/2 | 4/4 | — | Hosted course/progress/assessment isolation, real AI generation and full learning acceptance. |
| 9 | EYLO Study Planner | 1/1 | 1/1 | — | 1/1 | 2/2 | — | PARTIAL: subjects, exam dates, measurable session goals, rescheduling, 7/3/1-day revision planning, completion, and saved history. |
| 10 | EYLO Flashcards | 2/2 | 1/1 | — | 1/1 | 1/1 | — | PARTIAL: manual creation/editing, named collections, authorized note import, review outcomes, and SM-2 scheduling. |
| 11 | EYLO Quiz Generator | 1/1 | 1/1 | 1/1 | 1/1 | 3/3 | — | Hosted attempts/permission acceptance, actual AI generation and complete quiz product criteria. |
| 12 | EYLO Skills | 4/4 | 3/3 | — | 2/4 | 1/1 | — | Verified competence assessment and links to learning outcomes. |
| 13 | EYLO Career | 8/8 | 3/3 | 3/3 | 2/2 | 1/1 | — | PARTIAL: career opportunity discovery and profile-linked CV support exist; verified opportunity completeness is not claimed. Next: track user-owned goals and portfolio progress. |
| 14 | EYLO CV Builder | 3/3 | 1/1 | — | 1/1 | 1/1 | — | PARTIAL: CV data and local document parsing exist; template editing and verified exports need acceptance. Next: validate saved versions and DOCX/PDF output. |
| 15 | EYLO Interview Simulator | 4/4 | 3/3 | 1/1 | 2/4 | 1/1 | — | Live-provider evaluation, multi-round coaching and human acceptance. |
| 16 | EYLO Files | 3/3 | 1/1 | — | 1/1 | 2/2 | — | Hosted Storage bytes/authorization/quota, recovery and full product acceptance. Latest PR395 tree comparison does not replace main exact-ID and generation safeguards. |
| 17 | EYLO Create | 1/1 | 2/2 | — | 1/1 | 2/2 | — | Hosted Storage bytes/authorization/quota, recovery and full product acceptance. Latest PR395 tree comparison does not replace main exact-ID and generation safeguards. |
| 18 | EYLO Document Editor | 1/1 | 2/2 | — | 1/1 | 2/2 | — | Hosted Storage bytes/authorization/quota, recovery and full product acceptance. Latest PR395 tree comparison does not replace main exact-ID and generation safeguards. |
| 19 | EYLO Presentations | 1/1 | 1/1 | 1/1 | 7/7 | 1/1 | — | PARTIAL: Pitch Deck authoring/export exists; a general editable presentation workspace is not complete. Next: verify PPTX export and round-trip editing. |
| 20 | EYLO Spreadsheets | 4/4 | 2/2 | — | 2/4 | 1/1 | — | Multi-sheet/XLSX roundtrip and broader formula coverage. |
| 21 | EYLO Universal Search | 4/4 | 1/1 | — | 1/1 | 8/8 | — | Hosted RPC authorization, scale and additional product-source coverage. |
| 22 | EYLO Translate | 4/4 | 2/2 | 1/1 | 3/5 | 1/1 | — | Real-provider translation quality and multilingual/source review; author/year prose reference checks are manual. Numeric reference integrity is not semantic or scholarly truth verification. |
| 23 | EYLO Knowledge Graph | 3/3 | 1/1 | 1/1 | 1/1 | 5/5 | — | Hosted two-account RLS, full cross-product entity coverage, graph scale and human relationship/provenance acceptance. |
| 24 | EYLO Agent | 4/4 | — | 1/1 | 4/4 | 7/7 | — | Durable multi-step agent runs, cancellation/outcome audit, actual hosted OpenAI execution and complete Agent acceptance. |
| 25 | EYLO Workflow Builder | 4/4 | 3/3 | — | 2/4 | 2/2 | — | Conditional branches, scheduled/durable non-task workflows and cancellation orchestration. |
| 26 | EYLO Automations | 5/5 | 3/3 | 1/1 | 2/4 | 4/4 | — | User-defined schedules, durable cancellation and non-task orchestration. No separate automation database was added. |
| 27 | EYLO Research Radar | 2/2 | 1/1 | 1/1 | 6/6 | 3/3 | — | PARTIAL: scholarly watchlists and scheduled source monitoring exist; alert coverage and user controls need verification. Next: validate source deduplication, persistence and delivery. |
| 28 | EYLO Voice | 1/1 | 1/1 | 1/1 | 1/1 | — | — | PARTIAL: voice workspace exists; provider readiness, consent and persistent audio workflows require verification. Next: validate enabled speech services and accessible transcripts. |
| 29 | EYLO Smart Import | 1/1 | — | — | 1/1 | — | — | PARTIAL: supported CV/file parsing exists; no universal preview/mapping/rollback import flow. Next: build format validation and import history. |
| 30 | EYLO AI Verification | 2/2 | — | 1/1 | 2/2 | — | — | PARTIAL: citation/reference validation and source provenance checks exist; this is not general truth verification. Next: add claim-to-source comparison and human review. |
| 31 | EYLO Export Center | 4/4 | 2/2 | 1/1 | 4/5 | 41/41 | — | Hosted file-byte/Auth/privacy acceptance, MFA/passwordless and billing lifecycle, full DSAR/processor/log/backup retention review; no production activation. |
| 32 | EYLO Teams | 3/3 | 3/3 | — | 2/4 | 3/3 | — | Granular shared project/file access; joining a team does not share private records. |
| 33 | EYLO Meetings AI | 3/3 | 1/1 | 1/1 | 5/5 | 2/2 | — | PARTIAL: meetings, project links and action/follow-up records exist; transcription/recording require configured consent and provider verification. Next: validate the complete authorized meeting journey. |
| 34 | EYLO Connect | 3/3 | 3/3 | — | 2/4 | 2/2 | — | Messaging, blocking/reporting and moderation/trust workflows. |
| 35 | EYLO Community | 3/3 | 3/3 | — | 2/4 | 1/1 | — | Moderation, abuse response, policy/legal and community pilot acceptance. |
| 36 | EYLO Discover | 5/5 | 4/4 | 2/2 | 17/18 | 1/1 | — | Hosted proxy currently returns503 DISCOVERY_RATE_LIMIT_UNAVAILABLE; server credentials/RPC/trusted-IP setup must be verified in authorized staging. Human relevance/citation review and provider health remain open; Semantic Scholar429 is disclosed. |
| 37 | EYLO Studio | 4/4 | 3/3 | — | 2/4 | 2/2 | — | Linked media assets and advanced presentation/media authoring. |
| 38 | EYLO Activity History | 1/1 | 1/1 | — | 1/1 | 1/1 | — | PARTIAL: metadata-only owner-scoped records for supported writes; coverage is not a complete security audit trail. Next: verify transactional event coverage and retention in staging. |
| 39 | EYLO Admin Operations | 3/3 | 2/2 | 1/1 | 2/4 | 1/1 | — | Hosted operational monitoring, audit/retention policy and approved rollout tools; configuration flags are not health proof. |
| 40 | EYLO Feature Health | 1/1 | — | — | 3/3 | — | — | PARTIAL: service status reporting exists, but it does not verify every dependency or operational readiness. Next: replace hardcoded/partial states with real dependency checks and staging verification. |
| 41 | EYLO Auto-Save | 2/2 | 1/1 | — | 1/1 | 2/2 | — | PARTIAL: PARTIAL in main for Notes: autosave, session recovery, versioning and conflict protection; no shared save service for all products. Next: exercise reload/network/conflict flows in staging and add other editors only with recovery guarantees. |
| 42 | EYLO Self-Healing | 3/3 | 2/2 | 1/1 | 2/4 | 1/1 | — | Server-side remediation, durable repair jobs and rollback approval; this implementation recovers client read attempts only. |
| 43 | EYLO Offline | 3/3 | 1/1 | — | 2/4 | 2/2 | — | Hosted privacy acceptance, offline writes/sync/conflicts and cross-device key/backup recovery. |
| 44 | EYLO Accessibility | 2/2 | — | — | 1/2 | — | — | Full accessibility conformance audit, screen-reader/manual testing and acceptance across authenticated product surfaces. |
| 45 | EYLO Onboarding | 3/3 | 1/1 | — | 1/1 | 2/2 | — | connect goal completion to a first real task, verify cross-device completion behavior, and run hosted cross-account/RLS acceptance. |
| 46 | EYLO Feedback | 3/3 | 3/3 | — | 2/4 | 1/1 | — | Support notifications, service-level workflow and hosted operator acceptance. |
| 47 | EYLO AI Workspace Command Center | 2/2 | — | 1/1 | 2/2 | 2/2 | — | Durable execution tracking, cancellation/completion evidence and real hosted AI acceptance. |
| 48 | Evidence Ledger | 2/2 | 1/1 | — | 1/1 | 2/2 | — | PARTIAL: project evidence matrix and source-linked records exist; no append-only claim/evidence ledger. Next: add traceable claims and contradictory-source review. |
| 49 | Research Reproducibility Studio | 2/2 | — | — | 1/1 | 1/1 | — | PARTIAL: project protocol/provenance review exists; it does not capture a full software/data environment or reproduce analyses. Next: extend traceable protocol, analysis and environment records. |
| 50 | Research Collaboration Matcher | 4/4 | 2/2 | 2/2 | 2/2 | 2/2 | — | PARTIAL: researcher matching/discovery exists; availability and willingness are not verified. Next: retain only public evidence and state matching limits. |
| 51 | Academic Writing Assistant | 1/1 | 1/1 | 1/1 | 2/2 | 1/1 | — | PARTIAL: EYRA and project writing assistance exist; complete source-grounded drafting/revision workflow is unverified. Next: add citation-linked editing with provenance and export. |
| 52 | Methodology Coach | 3/3 | 3/3 | — | 2/4 | 1/1 | — | Expert/human review and richer method/analysis planning. |
| 53 | Peer Review Workspace | 3/3 | 3/3 | — | 2/4 | 3/3 | — | Hosted consent/revocation/deletion acceptance, blind/multi-round review, inline annotations and pinned versions. |
| 54 | Project Intelligence | 3/3 | 1/1 | 1/1 | 15/15 | 1/1 | — | Hosted project acceptance, user assessment of risk/progress interpretation, full project intelligence scope and actual source-grounded AI acceptance. No scientific success score is claimed. |
| 55 | Knowledge Timeline | 1/1 | 1/1 | — | 14/14 | 1/1 | — | PARTIAL: project timeline surface and saved dates exist; it is not a cross-workspace knowledge history. Next: connect source records and decision history with provenance. |
| 56 | Decision Workspace | 2/2 | 1/1 | — | 1/1 | 1/1 | — | PARTIAL: PARTIAL in draft PR #397: project-scoped alternatives, criteria, sources, choice, rationale, review date and outcome with compare-and-set saves. No score is fabricated. Next: staging persistence, concurrency, permission and mobile acceptance. |
| 57 | Research-to-Product Studio | 2/2 | 2/2 | 1/1 | 16/16 | 1/1 | — | PARTIAL: project startup/product concept tooling exists; commercial validation is not established. Next: tie problem and experiment planning to recorded evidence. |
| 58 | Research Intelligence | 4/4 | 3/3 | 2/2 | 17/18 | 2/2 | — | Hosted quota/backend acceptance, independent human relevance/citation review and representative end-to-end research workflows. |
| 59 | Thesis Studio | 4/4 | 1/1 | — | 2/3 | 3/3 | — | Hosted owner/isolation/persistence/history-retention acceptance, durable retention beyond the canonical last50 versions, real academic workflow acceptance and publication-grade document formatting. |
| 60 | Experiment Lab | 2/2 | 1/1 | — | 1/3 | 1/1 | — | hosted persistence, user acceptance, experiment/data attachment and analysis execution; no reproducibility claim. |
| 61 | Business Intelligence | 3/3 | 2/2 | — | 2/4 | 2/2 | — | Accounting connectors, longitudinal analysis and human business acceptance. |
| 62 | Literature Review Studio | 3/3 | 1/1 | 1/1 | 2/2 | 2/2 | — | PARTIAL: protocol and screening workflows exist; completeness and PRISMA compliance are not claimed. Next: verify search/import/dedup/screening and evidence extraction in staging. |
| 63 | Citation Network | 2/2 | 1/1 | 1/1 | 1/1 | 1/1 | — | PARTIAL: research knowledge graph and citation metadata paths exist; coverage gaps remain. Next: validate provider identity and expose citation coverage limits. |
| 64 | Research Ethics | 3/3 | 3/3 | — | 2/4 | 1/1 | — | Institutional ethics approval, document verification and regulated review acceptance. |
| 65 | Scientific Figures | 4/4 | 1/1 | — | 5/5 | — | — | PARTIAL: Research Data Lab plots local user datasets; it is not a general editable figure editor. Next: validate units, labels, calculations and export integrity. |
| 66 | Research Journal | 2/2 | 1/1 | — | 1/3 | 1/1 | — | hosted persistence and user acceptance; records are editable, not an immutable lab notebook. |
| 67 | Academic Supervisor | 4/4 | 2/2 | 2/2 | 1/1 | 2/2 | — | PARTIAL: supervisor discovery and meeting planning exist; secure review/version workflow is absent. Next: add role-bound feedback and revision states. |
| 68 | Conference Hub | 4/4 | 3/3 | — | 2/4 | 2/2 | — | Real conference-provider discovery, currency confirmation and hosted acceptance. |
| 69 | Publication Tracker | 2/2 | 1/1 | — | 1/3 | 1/1 | — | hosted persistence/user acceptance and configured reminders or publisher integration; no publisher status verification. |
| 70 | Research Budget | 3/3 | 1/1 | — | 1/2 | 1/1 | — | hosted acceptance, accounting integration and multi-currency workflows; no payments or banking connection. |
| 71 | Smart Forms | 3/3 | 3/3 | — | 2/4 | 1/1 | — | Public/team response collection, broader field types and hosted collection acceptance. |
| 72 | Survey Analytics | 4/4 | 1/1 | — | 5/5 | — | — | PARTIAL: local Research Data Lab can analyze user-provided numeric data; survey-specific privacy/statistics workflows are absent. Next: validate authorized survey data handling and disclosure safeguards. |
| 73 | Data Catalog | 4/4 | 1/1 | — | 1/3 | 1/1 | — | PARTIAL: Candidate adds a private Supabase metadata catalog with account RLS, server-enforced bounds, per-user fingerprint uniqueness, workspace export and account-deletion cascade. CSV bytes and values remain page-memory-only and are never uploaded. Hosted staging, cloud Storage integration, data-governance review and full product acceptance remain open. |
| 74 | Project Templates | 1/1 | — | — | 14/14 | 1/1 | — | PARTIAL: project templates create project drafts; broader linked-task/workflow creation remains. Next: validate resulting records and permissions. |
| 75 | Time Tracker | 2/2 | 1/1 | — | 1/1 | 3/3 | — | Hosted concurrent timer/account isolation and representative work-session acceptance. |
| 76 | API & Developer Hub | 3/3 | 2/2 | 1/1 | 2/4 | 3/3 | — | Hosted token lifecycle/provider configuration, organizational keys, SDK/webhook and write APIs. |
| 77 | Institutional Portal | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | — | PARTIAL: institutional analytics/admin surface exists; organization membership, delegated roles and privacy boundaries remain incomplete. Next: enforce institution roles without exposing personal records. |

## Release evidence and limits

The review used a GitHub tree snapshot with source files, tests, SQL, configuration and application branding. Historical screenshots, Git history and unrelated image assets were excluded. The initial inventory enumerated 960 branches, 59 open pull requests and 13 open issues. This was a targeted source review. It does not certify every branch, policy or feature. PR #941 covers related inventory work in separate files. File-level comparison found 25 open pull requests touching at least one candidate path. Review #898 and #660 in particular before merging. Shared paths do not by themselves imply conflicts.

### Implementation

- Report citation checks now accept unique positional IDs from the local source manifest used by Project Intelligence, presentations, gap analysis and research-to-product plans. Navigable EYRA citations still require safe URLs. Neither check proves a source supports a claim.
- The mobile command dialog retains its opener until a destination is chosen. Project title and actions use separate responsive grid columns. Notes explain unsaved state after cross-tab changes. Stale methodology editors block new generation until refreshed.
- Public Careers renders listing search with no user or owner context. Private goals remain restricted to the signed-in workspace. The browser test checks that public entry does not query private tables and follows each expanded provider link.
- The database row adapter now preserves the canonical owner as a non-enumerable property for receipt validation. It excludes reserved JSON fields, including forged owner and version metadata. Ownership must be checked before copying an entity because spreads and JSON exports omit this property. Database policy enforcement remains essential.
- Updated type boundaries, registered the disabled-by-default queue setting and aligned obsolete test doubles with owner, version, quota, route and retry behavior. Production quota and ownership controls remain in place.
- Discovery capture uses the existing gateway and ranking implementation. Evaluation binds annotations to a snapshot and reports nearest-rank latency and measured provider availability. The dated sample is unjudged.
- Added offline SciPy validation and optional embedded PostgreSQL checks. The pull request Files changed tab is the complete file manifest. Roll back by reverting the affected commits together. No migration was applied remotely and no billing change was made.

### Verification

- Node 24, locked dependencies with install scripts disabled. The base suite initially had 20 failures including one missing local configuration file. After restoring that tracked file, fixing code and updating stale fixtures, 2,386 Node tests passed with no skips. Imports, static types, lint and local production build passed. Local release stamping was unavailable. The largest measured JS chunk was about 605 KiB minified, below the 683.6 KiB ceiling. No load or field performance measurements were taken.
- Chromium with fixture transports passed auth, session boundaries, EYRA stream, Library, Discovery gateway, public landing, public career search, the 22-workflow product suite and the extended learning integration suite (37 logged checkpoints including grant recovery, scholarly provenance, researcher edits and account switches). These include keyboard and mobile checks. They do not establish accessibility conformance or hosted authorization.
- Service key, EYRA auth, greeting, partial retrieval and migration plan checks passed. The production dependency audit reported zero known vulnerabilities at execution time. This does not cover all security risks.
- Run `python scripts/integration/check-data-lab-scipy.py` from the root with SciPy 1.17.0. All 576 scalar comparisons on 64 deterministic samples passed for simple OLS, one-way ANOVA and Welch's t-test. Maximum absolute error was 2.13e-14. Other methods and real-world datasets require independent validation.
- Five synthetic ranking cases and the DOI suffix regression passed. One live COM-01 request returned ten records after 11,570 ms, with four available providers and one Semantic Scholar HTTP 429. Capture stopped with a nonzero exit as designed. No human Precision, nDCG or general latency claim is supported.
- On 2026-12-15 PGlite 0.6.3 replayed 47 canonical migrations and passed 21 SQL fixture groups. The embedded schema passed all 14 metadata checks. Docker, concurrent queue behavior, hosted Auth, Storage and production account deletion remain unverified. The fixture emulates Auth and Storage and uses a single session.
- For Peer Review Workspace (53) and Institutional Portal (77), replaying old grants during Storage setup had hidden two gaps in the initial migration sequence. The new migration checks RLS and validated foreign keys before granting the Auth admin membership deletion and key access, and read/update access to the peer connection key. The new privilege assertions run before Storage setup. A renamed key caused rejection and the correct migration ran twice successfully.
- The account deletion fixture uses the database owner for synthetic Auth deletion. It checked that the reviewer membership disappeared, the author's membership and manuscript survived unchanged and both reviewer references cleared. This is separate from the Auth role privilege checks. No hosted deletion was attempted.
- Two Node tests initially failed because their inventory expectations predated the new file. Updated counts reflect 31 local-only files against the captured history and 12 later files against the November manifest. Historical snapshots were retained. All 2,386 tests passed on rerun.
- A repeat read-only hosted check still failed all 14 metadata checks and only the main database branch was visible. Do not apply this grant migration in isolation. For rollback before application, revert the candidate commit. For a future staging trial, capture previous privileges first and restore only the verified changes.

To reproduce the optional SQL checks in a disposable local dependency prefix, run from the project root.

```sh
prefix=$(mktemp -d)
npm install --prefix "$prefix" --ignore-scripts --no-audit --no-fund @electric-sql/pglite@0.6.3
NODE_PATH="$prefix/node_modules" node scripts/integration/check-local-pglite.mjs
```

### Hosted checks and required owner decisions

Remote CI remains blocked. The Build, Product quality and EYLO Quality Gate workflows reported failure without recorded steps or an assigned runner on the first two PR revisions. The job log request returned no log. Inspect GitHub Actions annotations and runner availability before retrying. No remote CI success is inferred from local results.

1. The public identity probe observed bf0698555f1391cd73729952004a9abbd25fe45f in both the manifest and server response. It did not match the reviewed main revision. Confirm a separate immutable preview pinned to the eventual candidate.
2. The intended Supabase project was healthy at the service level. Branch metadata returned only main with MIGRATIONS_FAILED. The read-only contract check found all ten expected RPC signatures missing, both EYRA memory tables absent and two missing peer submission columns. The discovery quota RPC name did exist. The production metadata query inspected no user rows. RLS was enabled on 54 public tables. Four service coordination tables had no policies. Do not infer access correctness from these counts.
3. Reconcile the 25 hosted migration entries with the 53 repository SQL files using schema and content review. Version names alone are insufficient. Provide an isolated staging project, two distinct test accounts and a verified backup and restore plan. Run authenticated isolation, persistence, file access, deletion, migration and recovery acceptance there before considering production approval.
4. Arrange independent relevance judgments, citation and scientific review. Exercise AI budgets and provider recovery with authorized staging credentials. Test payments, webhooks, entitlements, cancellations and institutional boundaries in configured test mode. No live payments, mail delivery, recording, legal review or production deployment were authorized or exercised.
5. Both workspace and full-platform release gates returned NO-GO using the repository evidence templates on a local verification checkout. Require current CI and hosted evidence tied to the exact candidate, human sign-off and separate owner approval for production changes. No completion status was upgraded.

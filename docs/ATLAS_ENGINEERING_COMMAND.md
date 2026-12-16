# ATLAS engineering command — 2026-12-16 checkpoint

Status: draft coordination register, not a release approval. Canonical repository: this repository. Latest reviewed main: `25c1a09b70459c3875c8875e5bde490eb652e24a` (merge #1197). First commercial milestone: research-workspace-v1; preserve all 77 product capabilities. Primary hosting: Vercel. No paid upgrades, production merges, destructive actions or sensitive credential access without separate founder authority.

## Resume here

1. Read this register and the linked source-of-truth documents, then refresh main SHA, open PRs and exact-head CI before changing anything.
2. Reconcile existing candidates against current main and inspect path overlap. Prefer independently tested minimal diffs. No duplicate implementations.
3. Review #1203 (P0 checkout guard) and #1196 (disposable queue CI) on exact head; #1201 owns CI evidence workflow/runbook; coordinate rather than duplicate.
4. Proceed with independent scientific/research work if hosted staging is blocked.
5. Update this register on a dedicated branch with evidence, not projected progress.

## Registry and primary product ownership

Founder confirmed the seven specialist identities for cycle 002. Named PRs/handoffs evidence six specialist workstreams; ARGUS is the designated independent verifier, with no verified active branch or execution in this snapshot. No direct dispatch capability is available. These are engineering assignments, not GitHub user-account assignments or proof of agent execution. Earlier hypothetical names are retired.

| Workstream ID | Accountable specialist | Primary product IDs | Exclusive ownership and next deliverable |
|---|---|---|---|
| SEC | AEGIS | 31, 76 | Auth, authorization, privacy, RLS policy review, billing and developer-token security; #1209/#1212, #82/#291/#295 |
| AI | PROMETHEUS | 5, 24, 25, 26, 28, 47 | EYRA runtime, tools, receipts, consent memory, durable jobs; #1196/#1207/#1208/#1213 |
| SCI | ARISTOTLE | 23, 27, 30, 36, 48, 50, 51, 52, 58, 62, 63, 64, 67, 68 | Retrieval/source identity, scholarly quality, evidence, benchmark; #1200/#1211/#81 |
| DATA | NEXUS | 3, 4, 16, 21, 38, 41, 49, 54, 55, 56, 57, 59, 60, 61, 65, 66, 69, 70, 71, 72, 73, 74 | Canonical database/migrations, Projects/Library/Files, research records and data integrity; #1205/#1206/#573/#597 |
| PROD | ATHENA | 1, 2, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 20, 22, 29, 37, 43, 44, 45, 75 | Product UX, personal/learning/authoring, offline experience and accessible navigation; #1199/#83/#506/#619 |
| COLLAB | NEXUS | 32, 33, 34, 35, 46, 53, 77 | Canonical membership, consent, collaboration and institutional domain services; #1198/#1202; ATHENA UI, AEGIS access policy, PROMETHEUS AI |
| OPS | HERMES | 39, 40, 42 | Infrastructure, CI workflows, telemetry, safe recovery and deployment identity; #1201/#1210/#1059 |
| QA | ARGUS | — (independent verifier; no primary product implementation) | Exact-head CI, independent security/browser/SQL verification, release acceptance; no self-approval; #159/#309/#83 |

Seven specialists across eight non-overlapping responsibility rows; NEXUS owns DATA and COLLAB. ARGUS verifies independently rather than owning the implementation it accepts. ATLAS owns shared routing, package manifests, architectural decisions, this register and integration arbitration. NEXUS owns canonical migration implementation and AEGIS reviews security/grants; PROMETHEUS owns review-only EYRA SQL proposals and runtime, not canonical migrations. HERMES owns workflow configuration; ARGUS owns acceptance requirements; ATHENA coordinates shared UI with domain owners. No parallel runtime or competing persistence. Product IDs must match the canonical matrix exactly once.

## Authoritative backlog and acceptance references

Reuse [master roadmap](EYLO_MASTER_ROADMAP.md), [master execution tracker](EYLO_MASTER_EXECUTION_TRACKER.md), [research OS backlog](RESEARCH_OS_EXECUTION_BACKLOG.md), [technical audit](TECHNICAL_AUDIT.md), [77-product matrix](integration/product-matrix.json), [dated verification](integration/verification-20261214.md), [launch gate](LAUNCH_READINESS_GATE.md) and [market evidence](release/market-readiness-evidence.json). This register orders work and references those artifacts, not parallel replacement matrices.

| Priority | Task / existing tracker | Owner | State / acceptance |
|---|---|---|---|
| P0 | #159/#309 exact SHA CI and release provenance | ARGUS/HERMES | queued and Vercel failed at current main; all checks plus immutable preview required |
| P0 | #573 staging + migration contract | NEXUS/HERMES; AEGIS security review | blocked: separate authorized target, 14 gaps resolved, backup/restore and upgrade replay; #1205/#1206 |
| P0 | #82/#295 two-account Auth/RLS/Storage | AEGIS | unverified: #1209/#1212; positive owner and negative foreign read/update/delete/bytes, email recovery |
| P0 | #291 privacy/export/deletion | SEC | partial: no false completion; synthetic deletion and other account unchanged |
| P0 | #1203 masked Git index flags | ATLAS → independent QA review | implementation and local regression passed; full exact-head CI pending |
| P0 | #1196 queue PostgreSQL and #1045 approval receipts | PROMETHEUS/ARGUS | #1207/#1208/#1213, actual disposable execution and negative authorization/concurrency required |
| P0 | #1055 vs #1044/#1045/#1054 | ATLAS | reconcile current main and select one path, do not double merge |
| P0 | Stripe test entitlements | SEC | test mode only, signature/idempotency/revocation and no live charges |
| P1 | #81/#1200 scientific benchmark, #1197 source identity | SCI | frozen 50 query bank, independent human relevance and primary-source checks |
| P1 | #462/#507 live EYRA | AI | real completion, consent, scoped actions, retry/cancel and durable persistence |
| P1 | #83 core research journey, #597 Storage | DATA/QA | staging account → discover → save → Library → Projects → EYRA → export |
| P1 | #506/#619 career provider | PROD | honest provider failures and source links; no restriction bypass |
| P1 | #1198/#1202 collaboration | COLLAB | exact-head tests and consent/role scope |
| P2 | #1199 Discover continuity; #1059 Pages | QA | responsive signed-in/guest E2E; explicit Pages policy |
| P2 | product matrix outstanding criteria | all | exact product evidence and accessibility; no status upgrades without proof |
| P3 | advanced compute, autonomous workflows, new providers, native apps | domain owners | deferred behind P0/P1; existing products retained |

## PR integration queue — cycle 002

Start snapshot: 15 open issues, 67 open PRs; all 67 PR branch/head pairs retrieved. #323 closed as superseded during this cycle; refresh before next mutation. Active named branches and the integration/ATLAS branch searches reviewed; historical inactive branches not exhaustively audited. All active PRs target main except historical stacked #621 and #93. Main advanced two commits, only three Paper Reader paths changed; #1197 merged externally, no ATLAS production merge. Main unprotected; ruleset list empty.

| Owner | Candidate / exact head (prefix) | Observed acceptance |
|---|---|---|
| ATLAS | #1203 798f416; #1204 afa51af (before this checkpoint) | #1203 local 7/7 previous cycle, three CI queued; 2 ahead/2 behind main, no intersecting new main paths, mergeable on recheck; no needless rebase. #1204 CI queued. |
| NEXUS | #1205 324497c; #1206 7ee06d1 | Python syntax / reported V8 4/4 respectively; DB and all required CI queued. #1206 initially nonmergeable; reconcile exact current base. |
| PROMETHEUS | #1196 8211f05; #1207 f7e1bd7; #1208 5d8a6bb; #1213 6534dcd | #1196 Product quality PASS 49766416813; disposable 49766416695 queued, other gates queued. #1207/#1208/#1213 CI queued; reported #1208 helper 4/4, #1213 helper 3/3 and shim 14/14; no hosted verification. |
| AEGIS | #1209 8e9be06; #1212 417dab9 | Reported synthetic verdicts 10/10 and 9/9; handoff reports native 9/9 and 6/6 with one unchanged dependency hash mismatch for #1212. Require independent readback; CI queued, Build not returned for #1212. |
| ARISTOTLE | #1200 1e1d7c1; #1211 3d9297a | Exact-head CI queued/pending; #1211 reports deterministic 12 checks, #1200 human judgments absent. #1197 merged, hosted article retrieval not accepted. |
| ATHENA | #1199 d883417 | CI queued; guest and signed-in actual browser acceptance pending. |
| HERMES | #1201 2f16013 | Reported jq 9/9, full serial fixture timed out; CI queued/pending; event-specific concurrency correction pending. |
| ARGUS | no independently verified active branch | Review queue assigned in #1204; no sign-off inferred. |
| ATLAS arbitration | #1055 2a99473 | exact-head three CI PASS 49542363346/49542363362/49542363407, but old base and nonmergeable. Reconcile against current main rather than merge. |

Ten focused manifests (#1213/#1212/#1209/#1208/#1207/#1206/#1205/#1201/#1196/#1203) show no direct shared file paths; semantic dependencies remain. #1207 proposal depends on NEXUS canonical schema review, AEGIS replay retention and ARGUS actual SQL acceptance. #1209/#1212 use separate acceptance runners; avoid duplicate identity contracts. #1055 contains all 13 files of #1044/#1045/#1054: choose one reconciled candidate, not four. #1046 test-only, do not merge. #898/#660 overlap in 19 files per cycle 001; decompose. #1191 supersedes #1185. #1198/#1202 retain focused collaboration fixes. Hold broad/legacy and dependency upgrades until P0 integration; never close unresolved work solely because old.

#323 closed without merge after all four original patches compared to current main (relocated server config, canonical browser host pin, stronger preview checks). Exact main server blob 223dfaa124f75390e434b6c496ff41b3f738095e reconstructed and 12/12 native Node 22.16.0 synthetic configuration cases passed; frontend tests source-reviewed. No hosted acceptance implied. See #323 comment 7767114303.

Merge order: NEXUS/AEGIS security and data foundation → PROMETHEUS exact approval/receipts → research and product integrations → ARGUS acceptance → ATLAS review → explicit founder production authorization. No main merges, auto-merge, force push, or unnecessary branch rebases. All new pushes batched due to Vercel quota.

## Release blockers and founder register

- Current main exact-head CI: [Build](https://github.com/panagiotagrosdouli/eyloai/actions/runs/49771533968), [Quality Gate](https://github.com/panagiotagrosdouli/eyloai/actions/runs/49771533799), [Product quality](https://github.com/panagiotagrosdouli/eyloai/actions/runs/49771533717) queued; [Pages](https://github.com/panagiotagrosdouli/eyloai/actions/runs/49771533798) pending. Vercel failure links to build-rate-limit upgrade page. HERMES #1210 reports latest READY deployment at older 7f858431 (not independently rechecked here), free daily quota, staging blocked. Main unprotected/rulesets empty independently confirmed; founder must authorize production protection/settings and budget decisions. No retries or purchases.
- Product matrix on exact main: 77 unique IDs, all 77 Partially implemented. Market evidence ledger: all 15 checks NOT_RUN (ci, auth, isolation, files, projects, eyra, research, scientific_quality, funding, stripe, livekit, privacy, ux, operations, legal_pilot). Preserve these truthful statuses; no release promotion. 
- Latest documented hosted check: 10 missing RPC signatures, two tables, two columns; migration reconciliation and approved hosted staging blocked. Disposable local evidence not hosted acceptance.
- Market evidence ledger remains NOT_RUN; no pilot/public/commercial GO. Legal #84 and commercial #599 remain founder/business dependencies.
- Standing decisions accepted: canonical repository, existing stack, Vercel, Research Workspace V1, all 77 long-term capabilities, routine engineering autonomy, strict evidence. Escalate only financial, production, irreversible, sensitive credential, legal or major business decisions. Pages disposition remains unresolved; no settings changed.

## Architecture decisions and handoff

Preserve existing authenticated /api/eyra, RLS and canonical domain entities. No second runtime. Scope future logical EYRA roles through one tool registry with bounded context, explicit action consent, exact receipts, idempotency, cancellation and provenance. Preserve distinction between retrieved evidence, inference and human-reviewed claims. Changes to common API/DB contracts require compatibility tests and domain-owner review.

2026-12-16 execution: ATLAS reproduced release checkout false-clean condition with real Git 2.47.3 and exact main source blobs. #1203 head 798f4168144d0ffcd82302b08fecc9e56150651e rejects assume-unchanged and skip-worktree entries. Native Node 22.16.0 focused tests: 7 passed, 0 failed/skipped; syntax checks passed, remote blobs match local. Full CI and independent review pending. This is release verification hardening, not a user-facing feature or production attestation. Next: review #1196/#1201 and #1203 CI; compare #1200/#1044; obtain isolated staging when authorized. No agents activated by ATLAS; no main merge, hosted writes, or purchases.


## Cycle 002 handoffs and resume

Published seven named assignments in existing trackers: NEXUS #573 comment 7767126299; PROMETHEUS #462 7767127044; ARISTOTLE #81 7767128149; ATHENA #83 7767129016; AEGIS #82 7767129863; ARGUS #1204 7767130701; HERMES #1210 7767131439. These are actionable text assignments, no invented GitHub usernames, runtime activity or approval. No duplicate issue created.

Next: ARGUS review current exact-head CI and actual queue/upgrade SQL; ATLAS compare #1055 against latest main and reconcile components without double merge; NEXUS resolve #1206 base conflict; HERMES coordinate capacity, protected integration and staging; all other agents work only within named assignments. Read latest issue/PR comments and source commit before action. Full checkout blocked by GitHub DNS, so this cycle native testing was limited to reconstructed exact server config module; no full native suite, database, browser or hosted tests. No production changes, paid services or merges by ATLAS. Research Workspace V1 NO-GO. 

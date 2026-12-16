# ATLAS engineering command — 2026-12-16 checkpoint

Status: draft coordination register, not a release approval. Canonical repository: this repository. Reviewed main: `406df9f3f8697139352dd1add680e38ac2b714da` (merge #1195). First commercial milestone: research-workspace-v1; preserve all 77 product capabilities. Primary hosting: Vercel. No paid upgrades, production merges, destructive actions or sensitive credential access without separate founder authority.

## Resume here

1. Read this register and the linked source-of-truth documents, then refresh main SHA, open PRs and exact-head CI before changing anything.
2. Reconcile existing candidates against current main and inspect path overlap. Prefer independently tested minimal diffs. No duplicate implementations.
3. Review #1203 (P0 checkout guard) and #1196 (disposable queue CI) on exact head; #1201 owns CI evidence workflow/runbook; coordinate rather than duplicate.
4. Proceed with independent scientific/research work if hosted staging is blocked.
5. Update this register on a dedicated branch with evidence, not projected progress.

## Registry and primary product ownership

Only identities evidenced by actual named PRs are bound. PR authorship is not evidence that an agent is currently executing. No agent-dispatch tool was available in this session. Earlier hypothetical codenames are not active agent identities and must not be instantiated. Workstream slots below are actionable assignments, not claims of delegation. HERMES owns infrastructure/CI operations; ATHENA owns UX; neither has authority to bypass security or independent verification.

| Workstream ID | Existing identity / status | Product IDs (primary ownership; refer to product matrix) | Exclusive files/services and next deliverable | Dependencies / review |
|---|---|---|---|---|
| SEC | HERMES for infrastructure only (#1201); security/backend identity unverified | 31, 76 | Supabase migrations, auth/RLS, privacy, billing/token security; HERMES deployment identity and staging runbook. Reconcile #323 with main; #573 isolated staging, #82/#295 Auth, #291 privacy. | Founder-approved staging; independent security review; no production writes |
| AI | Identity unverified; task queue #1196/#1045 | 5, 24, 25, 26, 28, 47 | EYRA runtime, tools, receipts, consent memory and durable jobs; queue preflight and exact approval tests; #462/#507. | SEC schema; SCI source identity; DATA services |
| SCI | ARISTOTLE (#1200) | 23, 27, 30, 36, 48, 50, 51, 52, 58, 62, 63, 64, 67, 68 | Retrieval and provenance, benchmark and literature screening; reconcile #1200 with #1044/#1055 before merging; review #1197 Paper Reader identity. | DATA persistence; SEC access; independent human judgments #81 |
| DATA | Identity unverified | 3, 4, 16, 21, 41, 49, 54, 55, 56, 57, 59, 60, 61, 65, 66, 69, 70, 71, 72, 73, 74 | Canonical Projects/Library/Files and research records; compare #898/#660 against main; #597 hosted Storage acceptance. | SEC; SCI canonical sources |
| PROD | Identity unverified | 1, 2, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 20, 22, 29, 37, 75 | Personal and learning workflows, authoring, import/export; review #619/#506 and existing editor regressions; no duplicate storage. | DATA; AI; SEC |
| COLLAB | Identity unverified | 32, 33, 34, 35, 46, 53, 77 | Membership, consent, peer review, institutional scope; review #1198/#1202 as separate focused fixes. | SEC RLS; DATA identity; SCI researcher identity |
| QA | ATHENA UX (#1199); HERMES CI/release operations (#1201) | 38, 39, 40, 42, 43, 44, 45 | Independent acceptance, shared UI/layout, offline, release ledgers. ATHENA #1199 Discover continuity; HERMES #1201 exact SHA CI; #83 E2E and #1059 Pages decision. ATLAS #1203 checkout gate patch, independent review required. | All workstreams |

ATLAS owns shared routing, package manifests, architectural decisions, this register and integration arbitration. Each specialist proposes changes to files owned by another workstream through the owner; SEC alone authors shared migrations; QA coordinates shared browser suites. Domain ownership does not confer actual GitHub assignment or execution. Resolve remaining identities from verified repository/agent handoff evidence before binding.

## Authoritative backlog and acceptance references

Reuse [master roadmap](EYLO_MASTER_ROADMAP.md), [master execution tracker](EYLO_MASTER_EXECUTION_TRACKER.md), [research OS backlog](RESEARCH_OS_EXECUTION_BACKLOG.md), [technical audit](TECHNICAL_AUDIT.md), [77-product matrix](integration/product-matrix.json), [dated verification](integration/verification-20261214.md), [launch gate](LAUNCH_READINESS_GATE.md) and [market evidence](release/market-readiness-evidence.json). This register orders work and references those artifacts, not parallel replacement matrices.

| Priority | Task / existing tracker | Owner | State / acceptance |
|---|---|---|---|
| P0 | #159/#309 exact SHA CI and release provenance | QA/HERMES | queued/running and Vercel failed at observed main; all checks plus immutable preview required |
| P0 | #573 staging + migration contract | SEC/HERMES | blocked: separate authorized target, 14 gaps resolved, backup/restore and upgrade replay |
| P0 | #82/#295 two-account Auth/RLS/Storage | SEC | unverified: positive owner and negative foreign read/update/delete/bytes, email recovery |
| P0 | #291 privacy/export/deletion | SEC | partial: no false completion; synthetic deletion and other account unchanged |
| P0 | #1203 masked Git index flags | ATLAS → independent QA review | implementation and local regression passed; full exact-head CI pending |
| P0 | #1196 queue PostgreSQL and #1045 approval receipts | AI/QA | actual disposable execution and negative authorization/concurrency required |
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

## PR integration queue

Snapshot at session start: 14 open issues, 57 open PRs; #1202 and #1203 subsequently observed. Current count must be refreshed, not inferred.
- #1196, #1203 and #1201: separate focused candidate paths. Review CI, independent security/QA, current base. #1203 uses existing gate, #1201 adds manual evidence workflow.
- #1197 and #1200: SCI ownership; #1199 ATHENA; #1198/#1202 COLLAB; #619 PROD. Inspect actual patches and exact-head evidence before integration.
- #1055 contains all 13 files of #1044/#1045/#1054. Choose one reconciled candidate, not all four. #1046 is test-only evidence; never merge aggregate.
- #898 and #660 overlap in 19 files; decompose rather than wholesale merge. #323 stale/nonmergeable; compare current implementation before reapplying. #1191 already superseded #1185; do not reintroduce.
- Keep old PRs open until equivalence or intentional rejection is verified. Record disposition and evidence in native PR.
- Integrate foundations → source/record contracts → EYRA contextual integration → dependent personal/collaboration products → QA → owner review. No merging main here because main triggers production deployments. No unverified integration branch promotion or branch protection bypass.

## Release blockers and founder register

- Main exact-head CI (observed): [Build](https://github.com/panagiotagrosdouli/eyloai/actions/runs/49764830921) queued; [Quality Gate](https://github.com/panagiotagrosdouli/eyloai/actions/runs/49764830936) queued; [Product quality](https://github.com/panagiotagrosdouli/eyloai/actions/runs/49764830993) running; [Pages](https://github.com/panagiotagrosdouli/eyloai/actions/runs/49764831237) pending. Vercel reported failure linking to build-rate-limit upgrade page. Do not buy upgrades.
- Latest documented hosted check: 10 missing RPC signatures, two tables, two columns; migration reconciliation and approved hosted staging blocked. Disposable local evidence not hosted acceptance.
- Market evidence ledger remains NOT_RUN; no pilot/public/commercial GO. Legal #84 and commercial #599 remain founder/business dependencies.
- Standing decisions accepted: canonical repository, existing stack, Vercel, Research Workspace V1, all 77 long-term capabilities, routine engineering autonomy, strict evidence. Escalate only financial, production, irreversible, sensitive credential, legal or major business decisions. Pages disposition remains unresolved; no settings changed.

## Architecture decisions and handoff

Preserve existing authenticated /api/eyra, RLS and canonical domain entities. No second runtime. Scope future logical EYRA roles through one tool registry with bounded context, explicit action consent, exact receipts, idempotency, cancellation and provenance. Preserve distinction between retrieved evidence, inference and human-reviewed claims. Changes to common API/DB contracts require compatibility tests and domain-owner review.

2026-12-16 execution: ATLAS reproduced release checkout false-clean condition with real Git 2.47.3 and exact main source blobs. #1203 head 798f4168144d0ffcd82302b08fecc9e56150651e rejects assume-unchanged and skip-worktree entries. Native Node 22.16.0 focused tests: 7 passed, 0 failed/skipped; syntax checks passed, remote blobs match local. Full CI and independent review pending. This is release verification hardening, not a user-facing feature or production attestation. Next: review #1196/#1201 and #1203 CI; compare #1200/#1044; obtain isolated staging when authorized. No agents activated by ATLAS; no main merge, hosted writes, or purchases.

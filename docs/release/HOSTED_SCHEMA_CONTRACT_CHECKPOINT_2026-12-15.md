# Hosted schema contract remediation checkpoint — 2026-12-15

**NO-GO.** Read-only observation used SQL from main 7e8642a7476e35ce4252191de82bd87e1acc7642; subsequent main f67576f9033d9acba1142af3cbe687959082cf35 changes only the queue recovery files. 25/28 named objects and five of seven exact RPC signatures were absent. These are separate inventories, not additive to the narrower 14-item report. The two present exact RPCs had expected metadata grants in this observation.

| Existing source migration | Observed missing objects/signatures |
|---|---|
| 20261130100000_atomic_workflows.sql | Four exact RPCs: invite, member role, member removal, recurring task |
| 20261130113000_atomic_research_project.sql | Exact project creation RPC |
| 20261202120000_eyra_explicit_memory.sql | Two memory tables, two private helper functions, two public memory functions |
| 20261204073400_cover_remaining_foreign_keys.sql | Five named FK indexes |
| 20261204150000_peer_review_authorization_and_revisions.sql | Three private helper functions, revision counters table, authorization column, connection index |
| 20261204170000_personalized_onboarding_goals.sql | Goal RPC name and onboarding identity index; coordinate replacement signature with #894 |
| 20261204190000_universal_learning_search.sql | Search RPC name and two search indexes |
| 20261204210000_supervision_idempotent_submission.sql | Submission RPC name, request ID column, request identity index |

Definition statements were verified in source. This subset is NOT an independent runnable migration plan. Preserve canonical replay dependencies, review aliases, exclusions, later consent/revision/cascade changes and existing data constraints. Rehearse on approved isolated staging, with backup/restore and real two-account RLS tests. No production changes authorized.

Run the existing read-only scripts/hosted-schema-contract-preflight.sql on the confirmed target, export metadata JSON, then execute:
```sh
node scripts/check-hosted-schema-contract.mjs /path/to/metadata-report.json
```
The offline evaluator rejects incomplete, duplicated and unsafe evidence. It does not check all function signatures or RLS for name-only objects; keep all existing narrower backend and full release gates. A green report never authorizes hosted migration or release.

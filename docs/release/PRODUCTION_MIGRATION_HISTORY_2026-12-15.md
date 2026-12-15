# Production migration-history checkpoint — 2026-12-15

Read-only observation of the identified EYLO production project `kbzjngpzxpniaumlupaa`, compared against Git commit `0f8022cea73d87953b585b48a35c5b2a0f1e9ac6`. Source: Supabase migration-history listing, `supabase/migration-review-plan.json` and the historical reconciliation manifest dated 2026-11-28. No user rows read, migration applied, history repaired, resource created or cost accepted.

## Inventory

| Measure | Observed |
|---|---:|
| Remote migration-history records | 25 |
| Earlier historical versions still present | 19 |
| Additional remote versions since historical snapshot | 6 |
| Reviewed local SQL files | 54 |
| Canonical local replay files | 48 |
| Excluded pending review | 6 |
| Exact remote version + name filename matches | 2 |
| Remote entries without exact filename match | 23 |
| Canonical 14-digit filenames without exact remote match | 43 |
| Canonical short-date filenames without exact remote match | 3 |

Filename matching is a lexical comparison only: neither matched names nor unmatched versions prove SQL equivalence, schema compatibility or absence of application. Do not treat 46 unmatched canonical filenames as an executable backlog. Historical restoration bundles and renamed migrations require statement-level and catalog reconciliation. Preserve the earlier historical manifest unchanged.

## Complete observed remote ledger

| Version | Recorded name | In 2026-11-28 version inventory | Exact current filename |
|---|---|---|---|
| 20260817083110 | production_billing_entitlements | Yes | No |
| 20260817083217 | operational_services | Yes | No |
| 20260817083616 | security_hardening | Yes | No |
| 20260817083711 | analytics_rpc_boundary | Yes | No |
| 20260817083904 | analytics_smoke_verification | Yes | No |
| 20261115185428 | shared_discovery_quota | Yes | No |
| 20261115191303 | bridge_legacy_workspace_schema | Yes | No |
| 20261115192654 | eylo_life_tasks | Yes | No |
| 20261115192808 | eylo_life_goals_milestones | Yes | No |
| 20261115193737 | restore_missing_eylo_files_and_versions | Yes | No |
| 20261115194119 | restore_private_notes | Yes | No |
| 20261115194121 | restore_study_flashcards | Yes | No |
| 20261115194124 | restore_calendar_events | Yes | No |
| 20261115194126 | restore_research_dataset_catalog | Yes | No |
| 20261115194209 | restore_canonical_learning_time | Yes | No |
| 20261115194212 | restore_workspace_activity_history | Yes | No |
| 20261115194215 | restore_workspace_search | Yes | No |
| 20261115194217 | restore_private_file_search | Yes | No |
| 20261115194359 | restore_time_tracker_pause_resume | Yes | No |
| 20261129142052 | scholarly_provider_coordination | No | No |
| 20261129142801 | restore_eyra_conversations_snapshots_and_agent_ledger | No | No |
| 20261129143414 | restore_grant_applications_and_meeting_participants | No | No |
| 20261129144150 | restore_workspace_collaboration_and_developer_contracts | No | No |
| 20261129163111 | index_uncovered_foreign_keys | No | Yes |
| 20261129163112 | learning_lesson_progress_policy_qualification | No | Yes |

## Required recovery gates

1. Reconcile remote statement fingerprints and restoration bundle contents with reviewed sources, including the historical security-hardening divergence. Do not infer identity from names.
2. Verify schema and privilege compatibility against a fresh catalog-only snapshot. The existing 14-contract recovery inventory and EYRA memory preflight remain separate evidence.
3. Rehearse the reviewed recovery sequence and restore procedure against isolated staging. Disposable PostgreSQL CI is not hosted acceptance.
4. Require authorized isolated staging, two-account Auth/RLS/Storage acceptance, verified backup/restore and separate owner approval for any production application. Do not rewrite remote migration history or replay historical files merely to align filenames.

**Release decision: NO-GO. Production application authorized: false.** This checkpoint records history only and is not an executable migration plan.

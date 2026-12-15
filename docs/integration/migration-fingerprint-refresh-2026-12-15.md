# Migration fingerprint refresh — 2026-12-15

Pinned main: `c8639cc60d957d94cdbd9ba6c54f5042bd0f5db6`. [Machine-readable evidence](../release/evidence/2026-12-15-migration-fingerprints.json). Read-only query: `SELECT version::text, name, cardinality(statements) AS statement_count, CASE WHEN cardinality(statements)=1 THEN md5(statements[1]) ELSE NULL END AS sql_md5 FROM supabase_migrations.schema_migrations ORDER BY version;` All 25 entries had exactly one recorded statement. Compared 53 Git migration files: reused 44 historical MD5 fingerprints only for identical Git blob IDs at baseline commit `b44b2d4726bc3e92246139285fd6182f29789f29`; freshly hashed 9 connector-fetched files after checking reported blob IDs and UTF-8 byte lengths. The connector-side MD5 implementation passed the empty/abc reference vectors; native repository CLI not executed. MD5 here is equality evidence only, not a security guarantee. No SQL statements from registry or user data exported.

| Remote match status | Count |
|---|---:|
| VERSION_ALIAS_CANDIDATE | 19 |
| SAME_NAME_DIFFERENT_CONTENT | 1 |
| NO_CONTENT_MATCH | 3 |
| EXACT | 2 |

32 local files have no identical recorded remote SQL fingerprint. This is not a list of migrations safe to apply. Duplicate local version prefixes: 20260803.

## Review queue

| Remote migration | Classification | Local candidate(s) |
|---|---|---|
| 20260817083110 production_billing_entitlements | VERSION_ALIAS_CANDIDATE | 20260811053718_production_billing_entitlements.sql |
| 20260817083217 operational_services | VERSION_ALIAS_CANDIDATE | 20260817090000_operational_services.sql |
| 20260817083616 security_hardening | SAME_NAME_DIFFERENT_CONTENT | 20260817090500_security_hardening.sql |
| 20260817083711 analytics_rpc_boundary | VERSION_ALIAS_CANDIDATE | 20260817090600_analytics_rpc_boundary.sql |
| 20260817083904 analytics_smoke_verification | VERSION_ALIAS_CANDIDATE | 20260817090700_analytics_smoke_verification.sql |
| 20261115185428 shared_discovery_quota | VERSION_ALIAS_CANDIDATE | 20261113113010_shared_discovery_quota.sql |
| 20261115191303 bridge_legacy_workspace_schema | VERSION_ALIAS_CANDIDATE | 20261115190203_bridge_legacy_workspace_schema.sql |
| 20261115192654 eylo_life_tasks | VERSION_ALIAS_CANDIDATE | 20261112161818_eylo_life_tasks.sql |
| 20261115192808 eylo_life_goals_milestones | VERSION_ALIAS_CANDIDATE | 20261112163010_eylo_life_goals_milestones.sql |
| 20261115193737 restore_missing_eylo_files_and_versions | VERSION_ALIAS_CANDIDATE | 20261112190430_eylo_files.sql |
| 20261115194119 restore_private_notes | VERSION_ALIAS_CANDIDATE | 20261112154425_private_notes.sql |
| 20261115194121 restore_study_flashcards | VERSION_ALIAS_CANDIDATE | 20261112165449_eylo_study_flashcards.sql |
| 20261115194124 restore_calendar_events | VERSION_ALIAS_CANDIDATE | 20261112173500_eylo_calendar_events.sql |
| 20261115194126 restore_research_dataset_catalog | VERSION_ALIAS_CANDIDATE | 20261115090000_research_dataset_catalog.sql |
| 20261115194209 restore_canonical_learning_time | VERSION_ALIAS_CANDIDATE | 20261113062923_canonical_learning_time.sql |
| 20261115194212 restore_workspace_activity_history | VERSION_ALIAS_CANDIDATE | 20261112181000_eylo_activity_history.sql |
| 20261115194215 restore_workspace_search | VERSION_ALIAS_CANDIDATE | 20261112183722_universal_workspace_search.sql |
| 20261115194217 restore_private_file_search | VERSION_ALIAS_CANDIDATE | 20261112200000_private_file_search.sql |
| 20261115194359 restore_time_tracker_pause_resume | VERSION_ALIAS_CANDIDATE | 20261115181809_time_tracker_pause_resume.sql |
| 20261129142052 scholarly_provider_coordination | VERSION_ALIAS_CANDIDATE | 20261128145000_scholarly_provider_coordination.sql |
| 20261129142801 restore_eyra_conversations_snapshots_and_agent_ledger | NO_CONTENT_MATCH | None |
| 20261129143414 restore_grant_applications_and_meeting_participants | NO_CONTENT_MATCH | None |
| 20261129144150 restore_workspace_collaboration_and_developer_contracts | NO_CONTENT_MATCH | None |
| 20261129163111 index_uncovered_foreign_keys | EXACT | 20261129163111_index_uncovered_foreign_keys.sql |
| 20261129163112 learning_lesson_progress_policy_qualification | EXACT | 20261129163112_learning_lesson_progress_policy_qualification.sql |

Prioritize comparing divergent SQL and restored contracts (especially authorization and ownership) before reviewing new migrations. For exact matches and version-alias candidates, verify order, actual objects, policies, grants and constraints; never repair history solely because hashes match. For unmatched local files, classify restored/partially implemented/new prerequisites using #1047 hosted schema evidence. Keep historical migration filenames intact; use disposable fresh and upgrade replay and isolated two-account staging before an approved production plan. Do not execute migration repair, DDL, grants, or billing operations from this report. Release remains NO-GO.

## Security hardening divergence: current catalog follow-up

[Actual read-only metadata](../release/evidence/2026-12-15-security-hardening-metadata.json) checks the selected policy and trigger-helper contracts in local 20260817090500_security_hardening.sql (blob 4877434c0bc846747f7e218f8a12f5fbcc2fb1b8). 12/12 relations exist with RLS enabled, 35 policy rows observed. Seven workspace tables have authenticated SELECT/INSERT/UPDATE/DELETE owner predicates matching user_id; four service-only tables have service_role ALL policies and no anon CRUD table privileges. The three profiles policies bind id rather than user_id; the validated profiles_bridge_owner_matches CHECK(id=user_id) and both NOT NULL flags (id=true, user_id=true) support equivalence of these specific ownership predicates while the constraint holds. Both trigger helpers have empty search_path, and handle_new_user denies anon/authenticated EXECUTE. set_updated_at still has EXECUTE for those roles; the local migration only changes its search_path, not its grants. Eight workspace relations have some anon table privileges but no anon policies in this observed scope; table grants alone do not prove row access. Do not equate this metadata with a two-account RLS test, semantic equivalence of historical SQL, or all-security acceptance. The old same-name fingerprint divergence remains unresolved in the registry. Never replay or repair migration history from this result alone.

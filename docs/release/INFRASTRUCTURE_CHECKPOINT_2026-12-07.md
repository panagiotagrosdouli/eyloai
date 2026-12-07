# Launch infrastructure checkpoint — 2026-12-07

Status: NO-GO. Read-only hosted observations; not hosted acceptance or a release authorization.

## Verified baseline
- Main and Vercel production matched c1b811fe94bc71ec59000312d3064db0f1cd82af; deployment dpl_HdviGnVGLg3CuQqvxmkBz789XhoT READY.
- Production Supabase: 54 public tables, all 54 RLS enabled; 25 migration registry entries versus 52 repository SQL files. Counts are not a migration mapping.
- EYRA conversations, messages, agent runs and actions exist; policy counts 4, 2, 1, 1 respectively. This supersedes older absence observations, not the two-account acceptance requirement.
- Only development branch reports MIGRATIONS_FAILED. No owner-confirmed isolated staging target. Inactive project is not approved for reuse.
- Production environment names include OpenAI, Resend and Supabase credentials and Stripe price IDs; Stripe secret and webhook names absent. No secret values examined or provider calls made.
- Security advisor: leaked password protection disabled; five informational RLS-without-policy findings (private deletion jobs and four server-oriented public tables). Review grants and intended access before changes; do not add blanket policies.

## Next executable sequence
1. Reconcile live migration registry with canonical repository SQL on a disposable database; validate grants, RPC contracts, rollback and schema differences. Never blanket-push historical migrations to production.
2. Owner confirms isolated staging target and two synthetic test identities; no deletion, repurposing, paid upgrade or live schema changes inferred from this checkpoint.
3. Run exact-preview two-account auth, email, persistence, RLS, privacy deletion, EYRA live responses and Stripe test-mode acceptance using existing runbooks.
4. Review provider failures, scientific human evaluation, legal and recovery gates; preserve the 77-product inventory and its actual evidence.
5. Re-run release readiness on exact candidate; owner review and explicit production authorization remain required.

See ../LAUNCH_READINESS_GATE.md and MARKET_READINESS_RUNBOOK.md. No gate promoted; no runtime behavior changed.


## Migration reconciliation — read-only object inventory, 2026-12-07

Source reviewed at c1b811fe94bc71ec59000312d3064db0f1cd82af. The following 12 SQL files postdate the latest registered production migration (20261129163112). The checks below compare object presence, not full SQL semantics.

| Migration | Production observation |
| --- | --- |
| 20261130100000_atomic_workflows | accept_eylo_team_invite, set_eylo_team_member_role, remove_eylo_team_member, complete_recurring_life_task absent |
| 20261130113000_atomic_research_project | create_research_project_with_papers absent |
| 20261201193000_billing_webhook_owner_binding | apply_billing_entitlement exists; replacement body not yet compared |
| 20261202120000_eyra_explicit_memory | both memory tables and consent/search RPCs absent |
| 20261203123000_analytics_canonical_profiles | institution_memberships and analytics functions exist; definitions not yet compared |
| 20261203220000_eyra_memory_update_consent | prerequisite memory tables absent |
| 20261204073400_cover_remaining_foreign_keys | all five exact named indexes absent; equivalent indexes not ruled out |
| 20261204150000_peer_review_authorization_and_revisions | authorization_connection_id, revision counter table and named new private functions absent |
| 20261204170000_personalized_onboarding_goals | save_onboarding_life_goal absent |
| 20261204190000_universal_learning_search | search_learning_records and both named indexes absent |
| 20261204200000_supervision_first_revision_validation | prerequisite revision function absent |
| 20261204210000_supervision_idempotent_submission | request_id and submit_supervision_snapshot absent |

These are deployment gaps, not permission to replay SQL. Earlier migration history still needs reconciliation. Review source dependencies, existing equivalent objects, grants, function bodies, policy changes, transactional failure and rollback in an independently confirmed staging environment before any production change. Preserve timestamp order where dependencies require it. No user rows or credentials read; no database mutations performed. No tests or release gates promoted.

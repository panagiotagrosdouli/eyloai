# EYLO migration reconciliation candidate — 2026-12-02

## Scope and evidence

This candidate is based on `main` commit `3be3b5f9e2d7cd04b8ecbe93f93862f9c4032426`. The live migration history was read with a read-only query on 2026-12-02. No hosted SQL, history repair, reset, branch creation, or deployment was performed.

`supabase-migration-reconciliation-2026-12-02.json` records all 25 remote versions and all 44 local files. The classifications are:

- 2 exact version and SQL matches;
- 19 exact SQL matches whose local filename version differs;
- 1 SQL divergence, `security_hardening`;
- 3 remote-only versions with no exact local SQL match;
- 22 local-only files.

The 19 aliases are explicitly mapped in `version_aliases`. The original SQL for the three remote-only entries and the divergent security migration was recovered from read-only production queries, and all four original MD5 fingerprints were verified against the live-history snapshot. The SQL is preserved only in the private task workspace; it is excluded from this public-repository branch. These SQL strings are not active migrations and must not be replayed automatically.

The `security_hardening` diff contains four profile policy predicates that use `id` remotely and `user_id` locally. The live catalog reports both columns `NOT NULL`, the constraint `profiles_bridge_owner_matches CHECK (id = user_id)`, and `profiles.id` referencing `auth.users(id)`. This makes those four predicates equivalent under the observed constraint, but does not establish full migration or schema equivalence.

The earlier eight-item pending list was reclassified against the current remote history: versions `20261129163111` and `20261129163112` are now recorded remotely; the other six versions are absent. This is a history-status check, not an SQL replay result. The current 22 local-only files still require a schema-aware pending-plan review.

## Migrations intentionally excluded from canonical local replay

These six files remain outside `canonical_local_order` in `supabase/migration-review-plan.json`:

- `20260817090000_operational_services.sql`
- `20260817090500_security_hardening.sql`
- `20260817090600_analytics_rpc_boundary.sql`
- `20260817090700_analytics_smoke_verification.sql`
- `20260817091000_scheduled_monitoring.sql`
- `20261017090000_monitoring_discovery_uniqueness.sql`

The exclusion reasons remain in the migration review plan. Do not remove the exclusions as part of history repair.

## Local and CI validation

The source checks on this candidate validate the 25-way classification, the 19 unique fingerprint aliases, the prior eight-item reclassification, and the six exclusions. The four recovered original SQL fingerprints were checked locally against the database result and are recorded as metadata, not as public SQL. These source checks do not execute SQL.

This environment has no Docker, Podman, `psql`, `pg_ctl`, or Supabase CLI. Clean-database replay and historical-schema upgrade tests therefore remain unexecuted here. The repository has an existing GitHub Actions workflow, `EYRA schema preflight (disposable PostgreSQL)`, which runs a disposable PostgreSQL check and a full local Supabase acceptance stack. The `EYLO Quality Gate` separately tests canonical clean replay, observed legacy-schema replay, and the curated restoration bundle. Use those existing workflows on this exact branch before claiming migration execution passed.

## Hosted prerequisites and read-only preflight

Do not target production for the first replay. Before any hosted change, an accountable owner must identify a separate staging project and approve its exact project ref, reviewer, operator, execution window, and cost. The inactive `job` project is on the free organization, is not active, and has no development branches. It was not restored or repurposed; its stored data and safe reuse are unverified.

The following commands are read-only/preflight commands and must be run only after confirming the target in the CLI output:

```bash
supabase --version
supabase migration list --remote=STAGING_PROJECT_REF
supabase db push --dry-run --remote=STAGING_PROJECT_REF
```

The `db push --dry-run` output must be saved and independently reviewed. A normal `db push` is prohibited until the local history is canonicalized and the dry-run shows only the reviewed migration set. Do not pass production's project ref as `STAGING_PROJECT_REF`.

## Backup, execution, and rollback plan

Before a future staging rehearsal, obtain an authenticated direct database URL through the approved secret manager; do not put it in this repository or command history. Capture a database backup and a schema-only backup, then verify the archive is readable and restore it into a disposable database before relying on it:

```bash
pg_dump --format=custom --dbname "$EYLO_STAGING_DATABASE_URL" --file eylo-staging-before-reconcile.dump
pg_dump --schema-only --dbname "$EYLO_STAGING_DATABASE_URL" --file eylo-staging-before-reconcile-schema.sql
pg_restore --list eylo-staging-before-reconcile.dump
```

After the source migration set is proven by clean-install and legacy-upgrade CI, re-run the read-only migration list and dry-run against the approved staging ref. Apply only the reviewed, ordered set in staging. Re-query the schema catalog, RLS policies, grants, functions and migration ledger; run the two-account acceptance suite; then restore the captured backup into a second disposable database and compare the expected objects and row counts.

`supabase migration repair` only edits the migration history ledger. It neither applies nor rolls back DDL. It must follow a separately reviewed SQL/schema equivalence decision, never substitute for it. The version-alias map is evidence for that review, not blanket authorization to append 19 duplicate history entries. No repair command is currently approved because three missing local SQL files overlap existing product migrations and the complete dependency/order replay has not passed.

For rollback, stop the release and restore the verified pre-change backup into the same isolated staging project, or apply a reviewed forward-only corrective migration. Reverting a history record does not undo DDL. Production recovery would require separate authorization and an independently verified production backup.

## Current decision

Reconciliation candidate prepared; hosted reconciliation remains unauthorized. The blocker is now specific: this environment cannot run the required PostgreSQL/Supabase replay, and activating the recovered remote-only SQL alongside current local migrations has not been shown safe. Existing CI can close the local replay gap on the draft PR; staging identity, backup/restore evidence, and separate hosted-change approval remain external requirements.

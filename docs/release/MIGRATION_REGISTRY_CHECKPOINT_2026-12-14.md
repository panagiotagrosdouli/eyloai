# Migration registry checkpoint — 2026-12-14

Read-only observation of source `e4221d2ae8cb39baa55174e5ea7f4ba61a5098f1` and the live EYLO Supabase project. **NO-GO.** No migration history repair, SQL application, branch changes or production authorization.

## New evidence

- The GitHub Supabase Preview check 151560439160 reports "Remote migration versions not found in local migrations directory." This is separate from the Build runner failure.
- The latest Build attempt #2 (run 49262595866, imports job 151560863171) failed with no recorded runner steps; dependent build was skipped. Root cause remains unconfirmed.
- Read-only migration registry SELECT returned 25 rows, each with a single stored statement. All 25 version/name/MD5 triples match the December 2 reconciliation snapshot. MD5 here is historical content comparison, not a security attestation.
- Compare Git trees at b44b2d4726bc3e92246139285fd6182f29789f29 (last change to the December 2 reconciliation manifest) and e4221d2ae8cb39baa55174e5ea7f4ba61a5098f1: all 44 historical migration file Git blob IDs are unchanged, eight new files are present. All 21 files referenced as exact-content matches in the historical manifest remain unchanged.
- 52 current SQL files are represented by name in the local review plan: 46 selected for disposable replay, six excluded. This is inventory comparison, not a fresh execution or rehash of all 52 files.
- 23 remote versions are absent by version number in current migration filenames. The historical classifications are 2 exact version/content matches, 19 exact content with different versions, 1 content divergence, 3 remote-only entries. The eight newer files were not rehashed against the remote SQL in this checkpoint.
- Legacy duplicate version 20260803 remains present; do not rename, mark applied or replay all files blindly.
- Supabase rejected creation of eylo-staging under the Free plan. No isolated authorized staging database exists. Do not pause EYLO, delete the unrelated inactive project or upgrade without owner action.

## Repeatable read-only comparison

In a trusted SQL client on an explicitly identified project, export the result of this SELECT as a JSON array, outside the Git checkout. It contains only migration metadata and fingerprints, not SQL source or customer data.

```sql
select version, name, cardinality(statements) as statement_count,
       md5(array_to_string(statements, E'\\n')) as sql_md5
from supabase_migrations.schema_migrations
order by version;
```

From a reviewed local checkout, execute:

```sh
node scripts/inspect-migration-registry.mjs /path/to/registry.json
```

The comparator checks exact local file bytes and deliberately rejects multi-statement remote rows pending explicit normalization review. It reports exact matches, possible version aliases, same-version content conflicts, ambiguous matches and absent content. Nonalignment exits 1. Even an aligned inventory never authorizes remote application or proves schema equivalence. The command was not run against all 52 real local files in this environment.

## Recovery

Create an approved isolated staging database, review the six exclusions and the four historic divergent/remote-only SQL entries with the recovered source and dependencies, validate the canonical local replay and historical upgrade, compare schema and execute two-account RLS tests. Reconcile history only after actual staging acceptance, owner approval and backup/rollback review. Keep production unchanged and all 15 market gates unverified until real evidence exists.

See [historical reconciliation](supabase-migration-reconciliation-2026-12-02.json) and [launch infrastructure checkpoint](INFRASTRUCTURE_CHECKPOINT_2026-12-14.md).

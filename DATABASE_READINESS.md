# EYLO database readiness

> **Update, 29 December 2026: NO-GO.** Current evidence, fixes and blockers are in the
> [release report](docs/release/release-report-20261229.md); per-product status is in the
> [77-product table](docs/release/product-status-20261229.md). Text below is historical where it differs.

## 14-object contract

The authoritative source is `scripts/backend-contract-readiness.sql`.

The 14 objects consist of:

- 10 RPC signatures;
- 2 EYRA memory tables;
- 2 `eylo_peer_submissions` columns.

Repository source mapping exists across 10 migrations. A focused source inventory test passes.

## Status

- Previous hosted observations are not treated as current proof.
- Local replay not executed: Docker and Supabase CLI unavailable.
- `scripts/backend-contract-readiness.sql` not executed against a database.
- No production Supabase read/write or migration performed.
- Production project `kbzjngpzxpniaumlupaa` is not an isolated test target.

## Required local acceptance

1. Owner-approved Docker/Supabase CLI installation.
2. Fresh isolated local project.
3. Canonical migration replay.
4. Readiness SQL and privilege/RLS/column checks.
5. Disposable two-account isolation tests.
6. Record actual result JSON and commit hashes.

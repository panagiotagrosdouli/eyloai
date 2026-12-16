# AEGIS — Notes isolation checkpoint (2026-12-16)

Scope: isolated staging Notes CRUD, two verified disposable password accounts, both directions. Extends the general read-only RLS harness without changing its behavior or the database. See issues #291, #309 and #82. No collaboration, Storage, note-version direct permissions, other private tables, production activation or GDPR certification is implied.

## Operator procedure

Use the existing staging environment and credentials documented in [TWO_ACCOUNT_RLS_ACCEPTANCE.md](TWO_ACCOUNT_RLS_ACCEPTANCE.md). Independently match the owner-confirmed staging database and Preview. Use newly created synthetic-only accounts; never reuse production identities or real research. Set the additional protected environment acknowledgement `EYLO_NOTES_CRUD_ACK=DISPOSABLE_STAGING_ACCOUNTS_ONLY`. Run:

```bash
node scripts/verify-notes-crud-staging.mjs
node --test tests/notes-crud-isolation.test.mjs
```

The runner checks Auth identity independently, refuses redirects, uses random fixture UUIDs and the public key plus each user's own bearer. It verifies positive CRUD, denied foreign reads/updates/deletes, owner reassignment and forged inserts, and checks the owner's exact synthetic state after mutation attempts. Unexpected responses, missing positive controls, failed cleanup or logout fail the run. Only generated IDs are targeted, cleanup is additionally owner-filtered, and logs contain no IDs, credentials or research data. The runner reports a notes-only verdict, never release approval.

If interrupted, an authorized staging operator must inspect disposable account fixtures privately and remove only test-created data. Do not retry on production.

## Risk register and evidence

- AEGIS-001: P0 assurance gap; hosted test NOT RUN; notes-specific regression harness prepared.
- AEGIS-003: P0 staging blocker remains open.
- In-memory synthetic transport evaluation: 10/10 expected case verdicts (including duplicate identity/ID guards); no hosted/database calls. Node test suite and full exact-head CI pending.
- Independent ARGUS review and source-matched CI required before merge. No production changes authorized.
- Next: extend acceptance to note versions, projects and project links; coordinate storage with the existing Files acceptance work and EYRA with PROMETHEUS.

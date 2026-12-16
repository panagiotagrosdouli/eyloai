# AEGIS — note history and project isolation, 2026-12-16

Baseline: `efccca7abda9155a8e4906aa9ce61c1fc7f780fb`. Extends the existing disposable PostgreSQL workspace regression without altering production policies, migrations, runtime code or the shared Python runner. Uses only synthetic account IDs already created by the runner. Additional fixtures are transaction-scoped and rolled back.

## Acceptance

- Both owners create and revise notes associated with their own projects; verify exact historical snapshot and search result.
- Both directions: foreign current/history/search reads denied, foreign project associations rejected on insert and update, direct history writes denied for owner and outsider, and rejected mutations preserve snapshots.
- Anonymous note/history/search grants denied; authenticated history read-only, including column grants and truncate.
- Project deletion unlinks only the owning note and keeps the expected history; note deletion cascades to history. Final privileged local read confirms absence, not merely invisibility.

Reproduce from the exact candidate checkout with Docker installed, using the existing local-only runner:

```bash
python3 scripts/integration/test-local-postgres.py
```

The existing EYLO Quality Gate also executes legacy and curated restoration replay modes. Never point any SQL at a hosted database. No new workflow or migration is introduced.

Evidence: source review and candidate construction only; PostgreSQL execution NOT RUN in this session (no Docker or PostgreSQL executable). CI and independent review required. No hosted access, production changes, credential access or legal assurance. AEGIS-001/002/003/005 remain open. Coordinate NEXUS on schema compatibility, HERMES on exact-head CI and ARGUS on independent acceptance. Prior candidates #1209/#1212/#1214 remain open; see ATLAS #1204. Next: privileged API authorization and private file lifecycle tests.


## CI diagnostic follow-up

Prior disposable PostgreSQL preflight 49784171130 reported SQLSTATE 42702 (ambiguous column). The added DO block used array variables named `notes` and `projects`, which can collide with implicit relation-row references. Rename only the four fixture arrays, preserving every assertion and transaction boundary. This is a source-level repair hypothesis, not a reproduced database result. Exact-head PostgreSQL and full CI remain required.

# Read-only remote migration snapshot drift gate

The Supabase Preview check on merged main `90206cf1489e00ea22b72d39e8c3f24d0cf6e4a5` failed with `Remote migration versions not found in local migrations directory.` This is a migration-ledger mismatch, not evidence that the remote database should be changed immediately.

The `docs/release/supabase-migration-history-2026-12-02.json` inventory is a historical read-only observation, not a fresh production guarantee. Before preparing an authorized staging rehearsal, obtain a **new read-only migration inventory** from the **same approved target** with `project_ref`, `fingerprint_algorithm: "md5"`, and complete `{version, name, sql_md5}` entries. Keep SQL bodies and credentials out of the public repository. Compare the observations offline:

```sh
node scripts/check-remote-migration-snapshot-drift.mjs \
  docs/release/supabase-migration-history-2026-12-02.json \
  /secure/path/to/reviewed-current-migration-inventory.json
```

Exit status: `0` means the target project and all version/name/fingerprint entries match the historical snapshot; `1` means drift or wrong project; `2` means invalid/incomplete evidence. All outcomes retain `remote_application_authorized: false`. The tool never connects to a database, repairs migration history, applies SQL, uploads private SQL or attempts a deployment.

**Important:** A zero exit code proves only that the supplied inventory snapshots agree. It does not prove that the current database schema equals the expected schema, that the inventory was sourced honestly, or that migration aliases can be marked applied safely. A mismatch must stop historical planning until the new ledger, recovered SQL, dependencies, schema, RLS/grants and backup/recovery evidence are independently reviewed. A separate exact founder approval is required for every hosted write.

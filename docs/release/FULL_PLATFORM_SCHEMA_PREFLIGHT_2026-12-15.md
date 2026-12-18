# Full-platform schema preflight — 2026-12-15

Source inventory: `88eff6a98412156135434115b7107fce503349fc` (`docs/integration/product-matrix.json`). The catalog audit generates only a SELECT over pg_catalog for the deduplicated public table inventory; it does not read application records or modify schema. Use the same query on authorized staging after reviewed restoration and before two-account acceptance. The offline evaluator rejects missing, duplicate, unexpected or malformed report records.

## Observed production metadata only

- Required public tables: 56
- Present: 54
- Present with RLS enabled: 54
- Missing: eyra_memories, eyra_memory_preferences
- Present with RLS disabled: 0

Presence and RLS flags do not establish correct policies, RPC signatures, migration history, data preservation, grants or two-account isolation. The separate hosted contract preflight remains required. No hosted writes, staging approval or production release authorization.

## Reproduction

`buildPlatformSchemaAudit` and `evaluatePlatformSchemaAudit` in `scripts/platform-schema-audit.mjs` accept the canonical inventory and catalog report respectively. Only an authorized operator may execute the generated SELECT and supply the resulting rows. Verify exact source and environment independently. The shared staging configuration guard now refuses arbitrary keys and legacy anon JWTs for another ref. The local guard does not validate signatures or bind opaque publishable keys to a project; independently verify the actual credentials before use.

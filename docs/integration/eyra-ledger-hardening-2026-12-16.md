# PROMETHEUS ledger reservation proposal — 2026-12-16

Refs #462, #573, #1204, #1205, #1196. Baseline 406df9f3f8697139352dd1add680e38ac2b714da. This is review-only SQL outside the canonical migration chain; SEC owns eventual migration authorship. No runtime, feature flag, hosted schema or deployment changes. Coordination requested on #1204 and #1205; NEXUS/AEGIS/QA acceptance pending.

- Reserve an owner/request UUID in the same transaction as run insert; preserve the minimal key after history deletion. Backfill existing rows only; historical deletions cannot be reconstructed. Invalidate pre-cutover signed approvals and reconcile outstanding work; quiesce writers before any eventual reviewed cutover.
- Lock the owner-scoped parent during action reservation, serializing it with cancellation and terminal updates. Cancellation before reservation forbids new dispatch; reservation before cancellation may have an in-flight side effect. Never claim rollback or exactly-once external delivery.
- Preserve immutable run/action identity fields; keep existing FK failure behavior for missing/foreign parent and return no receipt for stopped parent.
- Registry stores only owner/request UUIDs. Account deletion cascades them; account-lifetime retention is a proposal requiring privacy approval. Authenticated and anon roles cannot access it, service role has only SELECT/INSERT.
- Existing ledger adapter fails closed if a tombstone prevents a run insert and history no longer exists. A specific retired-request response and PostgREST/signed approval replay test are follow-up work. No automatic retry.
- Existing disposable orchestration Python harness now executes the exact proposal after original tests, including two-session claims, both cancellation lock orders, duplicate/foreign IDs, rollback, mutation refusal, content deletion, backfill, and owner cascade. Actual DB execution pending; no database testing claimed. Full CI, exact-head PostgreSQL output, local PostgREST, hosted staging A/B acceptance, retention and SEC review required.

Next: confirm exact-head preflight and independent review; resolve #1045/#1055 overlap with ATLAS; implement retired request response and immutable workflow step reservation only after schema contract acceptance. Keep all runtime gates disabled. The SQL proposal is not an approved migration.

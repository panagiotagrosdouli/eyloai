# EYLO release decision, 26 December 2026

> **Update, 29 December 2026: NO-GO.** Current evidence, fixes and blockers are in the
> [release report](docs/release/release-report-20261229.md); per-product status is in the
> [77-product table](docs/release/product-status-20261229.md). Text below is historical where it differs.

**NO-GO**. No product has hosted acceptance. All [77 named products](EYLO-77-PRODUCT-VERIFICATION.md) remain partially implemented with acceptance NOT_RUN. The [dependency matrix](eylo-product-readiness-matrix.json) records implementation references, required tests and known gaps. Empty dependency lists mean unmapped. Phase and section IDs in [progress](eylo-phase-progress.json) receive no credit from source mapping.

Run `node scripts/generate-eylo-ultimate-dashboard.mjs --check` to verify these three files against the current acceptance matrix, integration inventory, competitive criteria and router. Either generator writes the same output. A change to acceptance requires an independent evidence review before regeneration. Prior execution snapshots describe earlier revisions only.

## Hosted acceptance and security

Preview has no configured variables in the observed Vercel inventory. The default Supabase branch reported MIGRATIONS_FAILED. Neither observation establishes the state of live records. No isolated hosted target or approval for writes. No live sign-up, recovery mail, live provider, billing or deletion exercise. The [prior hosted checkpoint](docs/release/hosted-acceptance-20261221.md) cannot authorize this revision.

The manifest classifies 120 names. Browser builds need both public Supabase variables. The tracked production configuration contains a public project URL and publishable client key. No privileged credential identified there. RLS and Storage policies must remain enforced. Run `npm run config:manifest` and `npm run config:check` in the intended environment without printing values. Revoke and rotate any privileged key discovered in client history before rebuilding.

## Database, authorization and recovery

[Isolated SQL results](docs/release/isolated-sql-20261226.json) cover 48 migrations, 21 suites, metadata assertions, schema drift rejection and an upgrade/rollback fixture. Reproduce with PGlite 0.6.3 in an isolated prefix, NODE_PATH pointing to that prefix's node_modules and `node scripts/integration/check-local-pglite.mjs --json`. Six files excluded by the existing plan. Reconciliation checks 19 old fingerprints, with 18 exact and one known divergence. See [database gates](DATABASE_READINESS.md). No remote migration authorization.

[Disposable Auth checks](scripts/integration/test-local-supabase.mjs) compare owner ID and payload before and after each denied update and delete. Review the [database workflow](.github/workflows/eyra-schema-preflight.yml) for Auth, Storage, export and deletion results on the PR SHA. Single-session SQL alone cannot exercise these boundaries.

Before rollout the database owner must reconcile migration history, capture redacted contract metadata, run two independent sessions against a disposable copy and verify stale updates are rejected. Restore a backup into a second isolated target and compare record and object counts, ownership, grants and content digests. Repeat A/B and deletion checks. Record recovery time and data loss against agreed targets. On divergence stop writes, preserve logs, restore the previous compatible build and validate the restored copy before redirecting traffic. No live rollback rehearsed.

## Core workflow and accessibility

The browser directory gate checks the rendered hosts, heading, keyboard skip target (except the open EYRA dialog), project links, console and overflow at 320, 390, 768 and 1440 pixels. It also exercises draft conflict recovery. Synthetic sessions cannot establish persistence across hosted logins. Review the workflow logs for executed checks.

- [ ] With consenting disposable accounts, register, recover by email, sign in, search and inspect a DOI, save, create a project, link the paper, attach a note and file, ask EYRA, export, delete records and delete the account.
- [ ] At each step exercise slow, empty, invalid, offline, retry and cancellation states. Reload and reauthenticate. Switch to B and verify no stale data, including cached downloads. Compare the export before deletion and check retained records against policy.
- [ ] Test keyboard focus return, screen reader announcements, zoom and physical touch devices. Run the [researcher pilot](docs/RESEARCH_VALIDATION_AND_PILOT.md) after consent and owner approval. No participants contacted or findings claimed.

## Scientific evaluation

No human ratings or live provider results. Use the [review protocol](docs/EYRA_HUMAN_EVALUATION_PROTOCOL.md) and [packet evaluator](docs/scientific-evaluation-runbook.md). Run diabetes prevention, graph neural networks, coastal adaptation and education inequality queries. Record coverage and DOI collisions for OpenAlex, arXiv, Europe PMC, Crossref and Semantic Scholar. Check Grants.gov separately against the official call and dates. Distinguish provider errors from zero matches. Repeat with timeouts, 429, partial and malformed responses. Record retry counts, cancellation, quota reservation and costs. Have reviewers label direct source evidence, model inference and uncertainty independently for each claim. Reject invented citations and claims beyond inspected material. Five deterministic ranking cases and the DOI suffix regression passed locally.

## Billing, privacy and operations

No isolated Stripe lifecycle evidence. Keep billing disabled. With test credentials only, verify signed checkout and renewal against entitlement changes, reject forged signatures, replay duplicate and out-of-order events, and verify failure, cancellation, expiry and revocation against server quotas. Retain sanitized event outcomes and access decisions only.

- [ ] Security owner verifies rate limits, alert delivery, sanitized incident logs and escalation. Exercise provider outage and access revocation with on-call staff.
- [ ] Privacy owner signs off terms, contact delivery, export scope, deletion and retention, including backups.
- [ ] Release manager attaches current SHA, CI results, authorized preview, hosted contracts, scientific review, billing and pilot evidence. Re-run both release gates. Keep release blocked while any evidence is missing.

# Security Audit

## Scope completed

Partial read-only source review of discovery request validation and quota enforcement, scholarly provider coordination and bounded response handling, Supabase server URL validation, API CORS, and EYRA route boundary imports. No credentials were read or reported. No production changes were made.

## Positive controls observed

- Hosted discovery quota enforcement fails closed when its durable Supabase RPC is unavailable.
- Rate-limit subjects are HMAC-derived from a validated client IP and a server secret.
- Provider responses are time- and size-bounded; malformed payloads and provider error bodies are not relayed as trusted results.
- Server-side Supabase requests validate an HTTPS Supabase project host.
- EYRA imports dedicated authentication, authorization, usage, and workspace-context modules.

## Not yet verified

- RLS coverage, policy correctness, grants, and migration safety.
- Cross-user isolation for saved records, projects, datasets, files, and graph data.
- Every API route's auth and authorization behavior.
- Stripe webhook signatures, idempotency, checkout ownership, and entitlement checks.
- Secret exposure through build output, logs, error paths, or environment configuration.
- Dependency advisories, CSP/security headers, CI protections, incident response, and backup/restore.
- Abuse and cost limits for all authenticated model and funding endpoints.

## Findings

No critical vulnerability is confirmed by the partial review. This is not a clean security bill: the unreviewed areas above remain open. The current status is **incomplete** until route, database, billing, and isolation evidence is available.


## Verified CI hardening (2026-11-30)

The read-only `eyra-schema-preflight.yml` and `public-production-smoke.yml` workflows checked out source with the default persisted GitHub credential, despite declaring only `contents: read` and performing no push. Their checkouts now set `persist-credentials: false`. A regression test covers both preflight jobs and the smoke workflow. The change passed the focused test (2/2) and full local `npm run check` (1,454/1,454 tests, build and bundle budget included). This narrows runner credential exposure; it does not replace branch protection, action pinning, or hosted authorization testing.

## EYLO-002 continuation (2026-12-01)

- PR #705 adds read-only `user_id=neq.<caller>` probes so the two-account smoke can detect third-owner rows; its exact-head Build, Product Quality, and EYLO Quality Gate all passed. It does not exercise writes, Storage policies, or production identities.
- PR #691 centralizes detection of private credentials in browser-exposed `VITE_*` variables and generated frontend bundles, while keeping findings value-free. Its head `03e36ed01f06401a06d778f7c122cea5f06f7dc6` is already an ancestor of current `main`; the exact implementation is present in the main tree. The historical PR remains open/non-mergeable and appears redundant; no secrets or environment values were modified.
- PR #711 corrects the EYRA memory-consent RPC's unauthorized timestamp update, with exact-head Product Quality and disposable PostgreSQL preflight passing. Its full Supabase integration acceptance belongs to an earlier ancestor commit. PR #712 additionally removes the unused private file description from the Knowledge Graph metadata query; the exact head passes its local suite and Product Quality CI.
- The latest recorded Supabase Security Advisor finding is disabled leaked-password protection, which requires an owner-managed paid plan/settings action. The service-only discovery rate-limit table has no client policy by design; do not broaden RLS to silence that INFO advisory.
- No accepted isolated staging capacity exists on the current Free Supabase organization. No production migration, Auth setting, billing, infrastructure, deployment command, or user data was changed in this cycle.

Security review status remains **incomplete**. The all-route authorization matrix, exact migration replay/reconciliation on an accepted isolated database, two-account hosted read/write/delete tests, Storage isolation, billing/webhook review, backup/restore, and incident-response review still require evidence. CI passes on open branches are not a production security certification.

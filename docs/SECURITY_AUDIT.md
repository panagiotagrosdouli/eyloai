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

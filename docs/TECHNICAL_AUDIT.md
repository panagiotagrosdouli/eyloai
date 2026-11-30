# Technical Audit

## Baseline evidence

Reviewed the repository README, `package.json`, `api/discovery.js`, `api/eyra.js`, `server/discovery-rate-limit.mjs`, `server/scholarly-provider-coordination.mjs`, `server/supabase-config.mjs`, `src/lib/api-cors.mjs`, `src/lib/discovery-response-limit.mjs`, and `docs/DISCOVERY_EVALUATION.md` through GitHub's repository API on 2026-11-30.

The README describes a React 18/Vite client, Supabase identity and persistence, Vercel serverless functions, scholarly-provider proxy, OpenAI Responses API, Grants.gov, and Stripe foundations. `package.json` defines import, type, lint, unit, build, release-readiness, and browser-test commands. The existence of commands is not evidence that they pass.

## Observed implementation controls

- Discovery constrains provider names, query size, result limit, page, country, DOI, and cursor.
- Hosted discovery requires a durable quota check and fails closed if quota service is unavailable.
- Provider calls have timeouts, bounded response-body reads, payload validation, shared cache/rate coordination, and stable error responses.
- Supabase server configuration accepts only an HTTPS `*.supabase.co` origin.
- EYRA route imports explicit authentication, usage, current-user authorization, tool registry, and workspace-context boundaries.
- API CORS is origin allow-listed or same-host and handles OPTIONS requests.

These are source observations, not independent security verification.

## Open audit work

- Inventory every API route and map authentication, authorization, and data accessed.
- Review all migrations, grants, RLS policies, and service-role usage.
- Trace user-scoped CRUD and storage object policies end to end.
- Review billing checkout/webhook replay handling and entitlement authorization.
- Inspect dependency advisories, CI workflows, environment manifest, release process, and Vercel configuration.
- Run the documented checks from a full checkout and record exact outputs.
- Measure client/server bundle and latency baselines.

No complete repository inventory or production verdict is claimed.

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


## Repository context and new verification (2026-11-30)

The checkout contains prior, broader audit records, including `docs/FULL_SITE_FUNCTIONAL_AUDIT.md`, `docs/INTEGRATED_EYLO_EYRA_AUDIT_2026-11-18.md`, `docs/DEPENDENCY_AUDIT.md`, and the 2026-11-28 commercial readiness review. These date-scoped records supersede any implication that no prior audit exists; reconcile each observation with current code and evidence before reuse.

On this working branch, `npm run check` passed after a CI hardening change: imports resolved, both TypeScript projects passed, ESLint passed, all 1,454 Node tests passed, the production Vite build passed, and the bundle budget check passed. The build still emits warnings for chunks above 500 kB (MeetingRoom 593.42 kB, PDF 558.13 kB, core index 507.39 kB); all remain below the configured 683.6 KiB regression ceiling. No UI performance or field latency conclusion follows from bundle output.

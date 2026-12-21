# EYLO architecture

EYLO is a Vite/React application with serverless/API handlers, Supabase-backed authentication/database/storage, and optional EYRA AI providers.

## Runtime boundaries

The Vite 8 build exposes a projected roadmap through `virtual:eylo-roadmap`. Keep release evidence in the repository. Review any new projected field for browser disclosure before adding it. The product matrix tracks both routes and embedded features. Resolve a directory slug against its host before testing navigation.

A refreshed session must belong to the initiating account. An expired renewal or conflicting verified identity stops the request. Password recovery targets the installation's own reset route. EYRA validates the raw prompt and tool mode before reserving usage. A short recognized rate limit can delay a provider retry within its original deadline. A completed tool action must never be replayed as a retry.

Treat source metadata and quoted findings as evidence, model output as inference, and missing or disputed support as uncertainty. Synthetic provider fixtures establish interface behavior only.

## Runtime layers

- Frontend: React/Vite, Tailwind and product/page components under `src/`.
- APIs: serverless-compatible handlers under `api/` and shared server modules under `server/`.
- Database/auth/storage: Supabase/PostgreSQL with repository migrations under `supabase/migrations/`.
- AI: explicit provider adapter for OpenAI or local Ollama; default none.
- CI/release: GitHub Actions and repository scripts/workflows.

## Boundaries

- Browser code must not receive server-only secrets.
- Server authorization is not inferred from UI state.
- Hosted production data/schema changes require separate authorization.
- Optional paid or metered providers require explicit opt-in and must not be silent fallbacks.
- Existing UI identity and product structures are preserved rather than replaced.

## Evidence

Focused 37-test provider/migration/product gate, import/type/lint/build gates pass. Full-suite baseline remains partially failing and is recorded in `TEST_REPORT.md`/handoff.

## Hosted test boundary

Before authenticated browser launch, the runner verifies the approved origin, Preview server identity and release manifest on both sides of capability inspection. The concurrency runner validates database identity separately and requires cleanup before success. See the [staging setup, rollback and 77-product matrix](docs/release/hosted-acceptance-20261221.md).

## Authentication boundaries

The OAuth callback clears provider fields from history and ignores obsolete async results. Staging browser suites check Preview identity before launch and the login origin before entering credentials. Keep runner credentials separate from Preview configuration.

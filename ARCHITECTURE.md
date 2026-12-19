# EYLO architecture

EYLO is a Vite/React application with serverless/API handlers, Supabase-backed authentication/database/storage, and optional EYRA AI providers.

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

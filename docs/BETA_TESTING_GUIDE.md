# Isolated Beta Testing Guide

## Free database and browser validation

The repository's GitHub Actions workflows use GitHub-hosted runners and disposable services. The Supabase acceptance workflow pins Supabase CLI 3.4.0, initializes an unlinked CLI project under the runner's temporary directory, starts Docker-based local Supabase, resets only that local database, and replays the reviewed local migration set. It uses synthetic Auth accounts and fixtures; it does not connect to a hosted Supabase project.

On a branch pull request, the Product Quality workflow installs the Playwright-compatible Chromium version associated with the lockfile and runs browser acceptance tests. The Supabase preflight workflow runs for migration, database-plan, database-integration, and core atomic-workflow changes. GitHub-hosted jobs are destroyed after completion; logs must not contain secrets or production data.

Selected Playwright journeys emit one-day workflow artifacts containing genuine browser screenshots of the running application with synthetic HTTP fixtures. These images document UI behavior only; they do not prove local database integration, hosted schema equivalence, or hosted RLS behavior. Copy screenshots into `docs/screenshots/` only after a reviewer inspects the image contents and records the exact tested commit.

## Local prerequisites

- Node.js 24 and npm matching the lockfile environment.
- Docker Desktop/Engine and the pinned Supabase CLI 3.4.0 for database acceptance.
- Playwright's browser installed with `npx playwright install --with-deps chromium` for browser acceptance.
- Synthetic test identities and generated temporary passwords only.

Run `npm ci`, `npm run check`, `npm run db:reconcile-manifest`, `npm run db:review-plan`, and `npm run release:readiness`. Local test data and Supabase keys must remain in disposable temporary directories.

## What these checks do not prove

Passing synthetic local acceptance does not prove equivalence with a hosted schema, hosted Auth configuration, production Storage permissions, rollback safety, or human-reviewed EYRA quality. Production and hosted staging remain separate authorization and evidence gates. Do not link the local CLI project to any hosted ref.

# EYLO deployment guide

No production deployment is authorized by this repository work.

## Local development

1. Use Node.js 24.24.0 from `.nvmrc` and a clean lockfile install. On Windows, install Git Bash or set `EYLO_TEST_BASH` to its executable for the workflow tests.
2. Run `npm ci`.
3. Configure only isolated local public Supabase variables if needed.
4. Run `npm run dev`.

## Free-tier preparation

- GitHub Actions: stay within account/repository limits.
- Supabase: use isolated local/Docker for development; hosted Free only with authorization.
- Vercel: Hobby only for eligible non-commercial use.
- Cloudflare: evaluate current terms and SPA/API compatibility.

## Deployment prerequisites

- No secrets in repository.
- Target environment explicitly identified.
- Production build and applicable tests passed.
- Supabase contract/staging acceptance completed.
- Owner authorization for target deployment.
- No live payments or automatic billing.

The existing Vercel configuration must not be changed or deployed from this directive without separate approval.

## Update verification before promotion

Run `npm run check`, `npm run config:manifest`, `npm run db:review-plan` and `npm run db:reconcile-manifest` locally. Install the matching Playwright Chromium with `npx playwright install chromium`. Set `EYLO_DIRECTORY_ROUTES=1` for `npm run test:e2e:products`. Keep browser state, private screenshots and credentials outside the checkout. Never prefix test secrets with VITE_.

Check all five PR workflows at the candidate SHA. Reconcile hosted migration history separately before any approved staging test. Require reviewed rollback evidence and verify effective response headers on the deployed SHA. Keep promotion blocked while either release gate fails. See the [December review](docs/release/full-update-20261221.md).

## Preview cancellation

If Vercel cancels the build, verify the Preview-scoped staging variables and deployment metadata before retrying. Keep the ignored-build guard enabled. See the [staging setup, rollback and 77-product matrix](docs/release/hosted-acceptance-20261221.md).

## Staging configuration templates

Use the [branch Preview template](config/preview.env.example) separately from the [private runner template](config/acceptance.env.example). Neither contains credentials or grants consent. Follow the [provisioning, verification and rollback checklist](docs/release/continuation-20261221.md).

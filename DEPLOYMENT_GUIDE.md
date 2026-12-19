# EYLO deployment guide

No production deployment is authorized by this repository work.

## Local development

1. Install/use a Node.js version compatible with `package.json`.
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

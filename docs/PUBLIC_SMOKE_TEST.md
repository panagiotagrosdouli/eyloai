# EYLO public smoke test

Run against a reviewed Vercel preview or staged deployment:

```bash
EYLO_EXPECTED_GIT_SHA="$(git rev-parse HEAD)" node scripts/smoke-public.mjs https://your-preview.vercel.app
```

The script checks the landing page, manifest, robots policy, public discovery and authentication route shells, and capability response. With a reviewed Git SHA, it requires both the manifest and the server deployment endpoint to identify that commit. The GitHub Actions workflow requires this SHA when dispatched. Running the script without a SHA checks route availability only. Redirects are not followed, including authentication and deployment-protection redirects. HTTPS is required except for localhost. No credentials are needed or accepted in the URL.

**A pass is not a launch approval.** Confirm the exact deployment commit on Vercel and complete all authentication, two-user Supabase RLS, evidence quality, billing, privacy, backup, monitoring and rollback checks in [LAUNCH_READINESS_GATE.md](./LAUNCH_READINESS_GATE.md). Never paste or commit secrets. A protected preview must be tested with an appropriately authorized browser or deployment mechanism; do not bypass protection in this script.

## Explicit five-source diagnostic

```bash
npm run release:probe -- --all-sources --commit <reviewed-40-character-sha> https://your-preview.vercel.app
```

This opt-in diagnostic checks release identity before and after a sample, requests one result from each of OpenAlex, Crossref, Europe PMC, arXiv and Semantic Scholar in sequence, and reports per-source status and safe error codes. It does not retry, does not send credentials, and skips provider calls if the initial identity does not match. A record is evidence of a spot retrieval only, not a relevance or full-platform acceptance result. It does consume normal discovery quota; avoid frequent repeats. Do not combine with identity-only or without-billing flags.

# EYLO free-tier architecture

## Goal

This document describes a EUR 0 additional-cost architecture using free eligibility tiers and local/free open-source tooling. It is a configuration and operating model, not a claim that every provider or service remains available at free tier or is commercially eligible.

## Development

- Source: GitHub repository.
- CI: GitHub Actions Free subject to account/repository limits.
- Application: Vite/React frontend and Node-compatible serverless/API handlers.
- Database/auth/storage: isolated local Supabase/Docker for development; Supabase Free only for explicitly authorized hosted acceptance.
- Local PostgreSQL fallback: repository disposable PostgreSQL harnesses where Docker is available.
- Secrets: environment variables or local secret stores; never committed.

## Runtime candidates

| Layer | Preferred zero-additional-cost option | Constraints |
|---|---|---|
| Static SPA | GitHub Pages or Cloudflare Pages where compatible | SPA routing/API rewrites must be verified; no production deployment without authorization. |
| Existing application/API host | Vercel Hobby only for eligible non-commercial use | Commercial use and usage limits require review; existing deployment must not be changed. |
| Database/auth/storage | Supabase Free/local Supabase | Hosted project eligibility and limits vary; no production migration. |
| AI local | Ollama/open-weight model on owner hardware | Hardware, model license and RAM/disk limits; not publicly hosted unless separately operated. |
| AI public optional | Existing OpenAI integration | Explicit opt-in, no fallback from local to paid, metered spending risk. |
| Source providers | Public APIs and official source pages | Rate limits, availability, attribution and terms. |
| Payments | Disabled until explicit owner approval | Stripe live payments may involve transaction fees; no automatic billing. |

## AI provider architecture

EYRA should use a provider interface rather than direct endpoint calls:

1. resolve provider from explicit configuration;
2. reject unknown or implicit paid-provider configuration;
3. select `none`, `ollama`, or `openai` only through explicit opt-in;
4. normalize provider responses to EYRA's existing structured/tool contract;
5. apply usage limits and caching;
6. report provider locality (local/public) and availability;
7. never silently switch to OpenAI after Ollama failure.

OpenAI may remain optional for existing deployments, but public-cost fallback must be disabled unless separately and explicitly configured. Ollama is suitable for owner-operated local inference, not presumed public availability.

## Data and resource controls

- Pagination and bounded RPC/query payloads.
- Storage lifecycle and deletion checks.
- Cache read-heavy/public metadata where provider terms allow.
- Usage reservation and limits.
- Avoid redundant CI matrices and repeated provider calls.
- Monitor database, bandwidth, storage and Actions usage against provider dashboards.
- Fail closed on missing or ambiguous configuration.

## Supabase

Local Supabase/Docker is the development source of truth for disposable replay. Existing migrations are to be replayed locally and the 14-object backend contract queried. Hosted Supabase remains read-only unless explicit staged authorization is granted. No migration is applied to the known production project from this work.

## Deployment

No unverified deployment is performed. Static builds, API compatibility and SPA routing must pass locally before any separately authorized preview. Existing Vercel configuration is not changed for this directive. Cloudflare and GitHub Pages require compatibility evaluation, not assumed production parity.

## Known limitations

- Free-tier limits and commercial eligibility can change.
- Supabase Free project pause/usage limits may interrupt hosted development.
- GitHub Actions and Pages limits vary by account and repository.
- Cloudflare compatibility depends on current Workers/Pages terms and application rewrites.
- Local Ollama quality/performance depends on owned hardware and open-weight model licenses.
- Publicly hosted AI cannot be guaranteed free; do not expose local-only assumptions as hosted functionality.
- A Docker/Supabase CLI runtime must be available for local Supabase replay.

## Verification policy

Complete means reproducible tests and evidence, not documented intention. Production readiness and deployment require explicit authorization, isolated credentials, hosted schema evidence and separately reviewed migrations.

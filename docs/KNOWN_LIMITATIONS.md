# Known Limitations

> **Update, 29 December 2026: NO-GO.** Current evidence, fixes and blockers are in the
> [release report](release/release-report-20261229.md); per-product status is in the
> [77-product table](release/product-status-20261229.md). Text below is historical where it differs.

This list records confirmed documentation limits and unverified areas; it is not a claim that every item is a product defect.

## Product limits documented by the repository README

- Discovery is a relevance aid, not a systematic-review protocol.
- Result quality depends on provider metadata, abstracts, and upstream availability.
- EYRA synthesis requires human verification.
- Funding coverage currently uses Grants.gov and is not global.
- Billing is described as early access pending required Stripe and server-side Supabase configuration.
- Scheduled monitoring and institution analytics require server-side configuration.
- No claim is made about publications, institutional partnerships, benchmark performance, or production adoption.

## Verification limits of this baseline session

- No local repository checkout was available in the workspace; source was inspected through the GitHub repository connector.
- No repository-wide file inventory, full migration/RLS review, build, automated test, staging test, or production probe was performed.
- UI/mobile/accessibility, latency, performance, and resilience measurements remain unknown.
- Human-judged scientific and EYRA evaluations remain unknown.
- Findings are based on a partial read-only source review and must not be interpreted as a security certification.

## EYLO-002 continuation (2026-12-01)

- A local checkout and dependencies are now available, and `npm run check` passed on the #716 implementation tree (1,452 Node tests, imports, TypeScript, lint, production build and bundle ceiling). This does not retroactively change the scope of the earlier 2026-11-30 baseline session above.
- Local browser E2E could not run because Chromium is not installed as an executable in the environment. The official Playwright browser download returned HTTP 403; exact-head GitHub Product Quality remains the browser test source for PRs.
- No accepted hosted staging project or synthetic test identities are available on the current Free Supabase plan. Two-account hosted RLS, Auth recovery, file bytes, durable save/reload/export/delete, live provider-backed EYRA, and production migration verification remain outstanding.
- Open PR CI and source checks provide branch-specific evidence only. They do not prove production isolation, researcher-reviewed scientific quality, availability, cost, adoption, or revenue.
- Existing PR dependencies remain open: #711 is stacked on #709/#710, #712 is a child of #711, and #713/#715 build on that chain. No PR was merged as part of this cycle.


## Current execution limits (2026-12-01)

- #711 is base-dependent and not main-compatible yet: a non-mutating current-main merge simulation found eight conflicts across product pages, migration/export preflight SQL and regression fixtures. The base stack needs semantic resolution and exact-head CI before landing.
- #693 now contains the refreshed #692 root, but exact-head Product Quality was still running at last poll; other downstream stack branches were not refreshed in this cycle.
- Full local checks and disposable database CI do not demonstrate hosted two-account RLS, production migration safety, live provider reliability, or researcher-reviewed scientific answer quality.
- CI/preview statuses can invoke configured preview workflows. No paid retry or additional resource was used; no production deployment, hosted migration, live billing change, or external customer communication occurred.

# EYLO known limitations

> **Update, 29 December 2026: NO-GO.** Current evidence, fixes and blockers are in the
> [release report](docs/release/release-report-20261229.md); per-product status is in the
> [77-product table](docs/release/product-status-20261229.md). Text below is historical where it differs.

## Current limitations (29 December 2026)

- No hosted acceptance for any of the 77 products; the 29 December migration is not applied to any hosted project.
- Live Auth, Storage, AI, scholarly providers, mail, meetings and Stripe are unverified.
- No manual assistive-technology or physical-device testing.
- The offline reload check logs aborted requests for some font files; the page still loads with fallback fonts.

The repository's dated [known limitations](docs/KNOWN_LIMITATIONS.md) is the detailed source. The historical consolidation pass recorded the following limitations; revalidate each against the release candidate:

- Docker/Supabase CLI unavailable locally.
- 14-object local hosted contract replay not executed.
- Historical consolidation run recorded 89 failures; this is not a current failure count. Consult commit-specific CI results before release.
- 77 products are inventoried, but not all independently verified.
- UI/UX before/after screenshots and comprehensive visual regression not performed.
- Local Ollama support is implemented but not executed against a local Ollama runtime.
- OpenAI remains optional and disabled unless explicitly configured.
- No paid services, production migrations or deployments were activated.

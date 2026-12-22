# EYLO known limitations

The repository's dated [known limitations](docs/KNOWN_LIMITATIONS.md) is the detailed source. The historical consolidation pass recorded the following limitations; revalidate each against the release candidate:

- Docker/Supabase CLI unavailable locally.
- 14-object local hosted contract replay not executed.
- Historical consolidation run recorded 89 failures; this is not a current failure count. Consult commit-specific CI results before release.
- 77 products are inventoried, but not all independently verified.
- UI/UX before/after screenshots and comprehensive visual regression not performed.
- Local Ollama support is implemented but not executed against a local Ollama runtime.
- OpenAI remains optional and disabled unless explicitly configured.
- No paid services, production migrations or deployments were activated.

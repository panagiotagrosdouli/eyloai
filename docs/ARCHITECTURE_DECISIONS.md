# Architecture Decisions

## ADR-001 — Keep public discovery behind the same-origin server proxy

**Status:** Existing architecture observed; not a new decision.

**Context:** The README describes the Vercel discovery proxy and local/development fallback. `api/discovery.js` contains provider validation, quota enforcement, cache/rate coordination, timeout, payload validation, and bounded response processing.

**Decision observed:** Centralize production provider access behind a server route, with configured credentials kept server-side and bounded responses.

**Consequences:** Enables shared quotas, caching, stable error handling, and provider-specific controls. Adds dependence on Vercel and Supabase coordination availability. The implementation must continue to fail transparently rather than present provider failures as empty evidence.

## ADR-002 — Separate evidence from model inference

**Status:** Product trust principle documented in README and discovery evaluation protocol.

**Decision observed:** Retrieved scholarly records are inputs with provenance; AI synthesis requires human review; citation counts are not quality scores.

**Open review:** Confirm the UI and API preserve these distinctions throughout all workflows. No UX or human evaluation was performed in this baseline.

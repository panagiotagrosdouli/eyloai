# EYLO Premium UI/UX evolution — first integration slice
Owner: ATHENA; coordination: ATLAS; independent acceptance: ARGUS.

## Scope
Keep existing EYLO/EYRA brand assets, theme tokens, authentication, routing, public Discover and the current research dashboard. This candidate promotes the canonical Library into primary navigation and the five-slot mobile bar, while Learning remains a direct mobile menu destination. The existing EYRA action remains central and capability-gated. No new backend, persistence or agent runtime.

## Acceptance
- Desktop at 1024 and 1440: no header overflow; compact Library/Learn icons retain accessible text and labels; keyboard focus is visible.
- Mobile at 320, 390 and 768: five-slot bar (Home, Discover, EYRA, My workspace, Library); Learning remains reachable through the menu; no horizontal overflow.
- Library has an independent active state; Projects must not also be announced as the current page on Library.
- Existing routes, public search, guest registration and authenticated data boundaries remain unchanged.
- Light/dark, keyboard, screen reader and authenticated browser acceptance; record exact SHA and actual evidence.
- Run npm run check and applicable browser tests. Added source regressions are not a substitute for browser acceptance.

## Next slices
1. Coordinate Discover -> Library -> Projects -> EYRA handoff with #1199, #1218, NEXUS and PROMETHEUS.
2. Refine existing Home hierarchy using real owner-scoped recent work, research search and capability-aware EYRA. Avoid a second dashboard or invented progress indicators.
3. Review reusable page shells, typography, spacing, feedback and mobile behavior; preserve existing brand.
4. Review #814 and #898 before any overlapping redesign. ATLAS owns integration.
5. ARGUS records independent accessibility and performance results before release.

No production promotion or automatic merge authorized. No new preview retries while infrastructure is rate-limited. No browser or full-repository test execution claimed in this candidate.

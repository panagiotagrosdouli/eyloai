# ATHENA — contextual EYRA companion candidate, 2026-12-16

## Ownership and continuity

- Main inspected: `25c1a09b70459c3875c8875e5bde490eb652e24a`. Existing #1199 head `d883417791b877162275996fd3212cc1664af239` remains open/draft and 0 behind. Its three Actions workflows (49772363862, 49772363864, 49772363968) are queued; Vercel reports deployment quota failure. No quota-only redeployment requested.
- ATLAS coordination register: #1204. #1199 remains the Discover-to-Library acceptance candidate. This separate PR is restricted to the existing contextual research companion and its tests; no edits to shared router, persistence, PaperSummary scientific scope, EYRA executor, or command center.
- Reviewed changed-file inventories for #814, #898, #1200, #1211, #1213, #1207, #1208, #1196, #1204 and #1055: no identified direct overlap in candidate paths. Recheck before integration.

## Implemented

- Existing account-scoped EYRA client receives the initiating owner's identifier; component remounts on account/paper metadata change, aborts on unmount, prevents simultaneous requests and ignores obsolete completion.
- Explicit capability check on user request. Unknown/offline and disabled are distinct; neither sends AI requests. A true capability flag only permits the existing authenticated invocation; no claim of verified deployment health. Retry explicitly refreshes status.
- Cancellable read-only guide, bounded 15-second AI request timeout, generic failure and recovery message, metadata-only provenance label. Cancellation stops the local request and suppresses results; it is not proof of server-side execution termination.
- Shared design pattern: existing semantic tokens, 44px minimum-height actions, keyboard focus-visible outlines, disclosure aria-expanded, live checking/unavailable states, alert errors. No new dependencies, brand assets, or persistence.
- Browser fixture added to existing Library suite (390/1440px): disabled/unknown availability with zero AI invocations, explicit retry, successful synthetic read-only response, provenance, close/reopen without a duplicate request. Not yet executed.

## Actual verification

Node 22.16.0: `node --test tests/eyra-research-companion.test.mjs`: 7 passed, 0 failed/skipped. Includes six executable request-behavior tests and one component source-wiring test. `node --check src/lib/research-companion-request.mjs` passed. Git blob hashes checked against the locally tested files:
- helper `99e462a33701a05ac1561cc2f54621f0ac097e69`
- test `c5a1f4c38801fa9beb45dd68411ffeee89085b65`
- component `f018d524ff14253ee89a170a0e9e4b6b7c96bd5e`

Full clone unavailable (GitHub DNS resolution fails from local runtime); no full build, typecheck, browser, real provider, or WCAG verification claimed.

## Completion inventory delta / next actions

Canonical 77-product inventory: `docs/release/current-product-acceptance-matrix.json`. Do not change acceptance status without exact-head end-to-end evidence. This patch is a candidate delta for contextual EYRA / Library; no product added. Prior #1199 persistent checkpoint remains on its own branch.

1. Review exact-head CI and run `npm run check`, `npm run test:e2e:library`, plus #1199's discovery gateway regression. Independently validate cancellation focus, 320/390/768/1024/1440 layouts and account-switch behavior with ARGUS.
2. PROMETHEUS/ARISTOTLE review metadata-only wording and existing protected API; NEXUS review interaction with canonical saved records. ATLAS owns integration sequencing. No approvals inferred.
3. Next highest-impact task: contextual availability and recovery in Paper Reader's other AI controls, with scientific/AI owners; preserve full-text reading and citation verification when AI is disabled. Follow with shared workspace navigation and keyboard focus audit. Preserve all 77 products and existing identity.

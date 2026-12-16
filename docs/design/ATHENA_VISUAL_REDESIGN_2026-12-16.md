# ATHENA — Real visual redesign, slice 1
Owner: ATHENA; integration: ATLAS; independent visual acceptance: ARGUS; preview: HERMES.
Baseline main: efccca7abda9155a8e4906aa9ce61c1fc7f780fb.

## Implemented candidate
- Real desktop navigation rail with compact and expanded states, grouped existing routes, original EYLO logo, existing all-tools finder, profile and settings. Existing mobile menu and five-slot navigation preserved.
- Workspace header with identity, command search and retained theme, notification, EYRA and sign-out actions.
- Home composition: navy research search panel, separate capability-aware EYRA companion, visually distinct quick actions, responsive recent-work grid. Existing owner-scoped data and guidance remain; no synthetic saved records.
- Shared scoped layout, panel, control and typography vocabulary; container queries based on available Home width; light and dark sidebar palettes.
- Existing route, provider, auth, data, and mobile behavior must remain intact.

## Visual verification
Pending authorized authenticated browser baseline and candidate capture. Direct git checkout blocked by DNS in current execution environment. Existing opt-in tests/e2e-eylo-2030.mjs now includes 1920px and sidebar toggle checks; capture both exact commits using separate artifact directories, synthetic test account, EYLO_E2E_ALLOW_SCREENSHOTS=1. Capture /home, /search, /projects, /library and mobile navigation at 320, 390, 768, 1024, 1440, 1920, light/dark. Verify no horizontal overflow, keyboard, dialogs, routes, data and design quality. Do not publish private user data or claim acceptance before execution.
## Integration
Historical #814 touches EyraHome, #318/#91/#324/#331/#473 touch AppLayout or Home. Compare current changes, reconcile via ATLAS; no blind merge. #1228 contrast token fixes remain independent; review combined contrast. HERMES: use authorized preview when quota allows; no retries against rate limit or new paid resources. 
## Remaining visual work
EYRA conversation, Discover/results, Library/Paper Reader, Projects, data tables, learning/productivity, collaboration, funding, public landing, settings. No completion claim for any entire product; verify actual deployed interface with ARGUS.

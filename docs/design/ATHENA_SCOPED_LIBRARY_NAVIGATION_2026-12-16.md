# ATHENA — project-scoped Library navigation checkpoint (2026-12-16)

Base main: `efccca7abda9155a8e4906aa9ce61c1fc7f780fb`. #1218 (contextual EYRA) and #1222 (primary Library navigation) are merged. #1199 remains draft at `b2631125dabf4feb743f9bb7052f275cd0f2271e`; latest quality/build runs queued/pending. #1216 owns PaperSummary and #1226 owns article XML identity; do not duplicate or edit their files. #1228 owns theme contrast, #1232 owns graph navigation. Checked candidate file paths against #1199/#1216/#1228/#1232/#814/#898/#1204/#1221/#1200/#1219/#1226; no direct overlap identified.

## User journey
Direct /library?project_id=…&focus=… previously used a generic Projects fallback. The existing navigation model now recognizes exactly one syntactically valid database UUID and supplies the exact project parent, with generic readable labels. Ambiguous/malformed selectors retain the existing fallback. The actual preceding in-app URL takes priority when present. This is navigation, not an authorization decision: destination access remains under the existing authenticated project route and owner-scoped data loader. No storage, API, routing manifest, or persistence changes.

## Shared UI and acceptance
Reuse existing tokens, focus outlines and 44px breadcrumb link heights; mobile breadcrumb moves to its own line below Back. Preserve existing desktop layout and brand. Added assertions to the existing Library browser suite at 390/1440px for direct focused project parent, breadcrumb labels, overflow, and exact in-app predecessor. Browser assertions not executed.

## Evidence
Native Node 22.16.0 focused tests: 5 passed / 0 failed. Helper syntax check passed. Base helper Git blob `a0e741aa7ed58387f4430a6f795d75bfe03096ce` matched local reconstruction. Candidate helper `c264faca4c14627d18e1ee1482196c4335ae2679` and test `e3b1265085bc733c81e344a1c067b80a8eb983dc` matched GitHub blobs. Full checkout still fails GitHub DNS. No full CI/browser/WCAG acceptance claimed.

## Next
ARGUS: independently run scoped Library regression and 320/390/768/1024/1440 layout, keyboard focus and real account boundaries. ATLAS: coordinate #1199/#1216/#1226/#1228/#1232 before integrating. NEXUS: preserve project/Library authorization; ARISTOTLE/PROMETHEUS: review Paper Reader/AI controls with existing owners. Preserve canonical 77-product matrix; no acceptance promotion. Next independent UX slice: continue shared page shell and Home hierarchy once ownership is checked. No quota-only redeployment, merge, or production promotion requested.

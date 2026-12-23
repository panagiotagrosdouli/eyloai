# Universal research and engineering architecture — proposed ADR

Status: proposed, not implemented or release-approved. Baseline main a4b6e4673227d2e1905dd6c1eee77ad97662cfb5.

## Decision
Use project-centered workflows and composable capabilities rather than discipline-specific copies of the 77 products. Discipline is optional, multi-valued and editable; never gate access by discipline. Preserve existing routes, user records, dark mode and brand. Reuse the canonical product acceptance matrix and EYRA tool registry; do not introduce competing product IDs.

## Capability contract
Each executable capability declares stable ID/version, input/output schema, supported data shapes and units, prerequisites, numerical limits, execution location, permissions, side effects, provenance and validation evidence. Distinguish deterministic computation, external retrieval, AI inference and human judgment. Only registered executable capabilities may be advertised as available. Unsupported methods must return explicit limitations, never simulated results.

## Shared workflow
Question -> project context -> data acquisition -> method selection -> validation -> execution -> interpretation -> reproducible artifact. Allow direct entry, paste and supported imports; CSV is optional. Support tabular, time series, text, spatial, image and signal data through versioned adapters, not forced conversion to tables. Preserve units, missingness and source provenance. Separate raw data from derived results; explicit consent before external processing.

## Initial vertical slices (proposed)
- Experimental science: existing Data Lab algorithms, assumption diagnostics, effect estimates and reproducibility.
- Robotics/engineering: telemetry, coordinate frames, units, kinematics and control simulation; start with offline synthetic fixtures, no physical actuation.
- Computing: code and model evaluation with isolated execution, resource limits and no ambient secrets.
- Humanities/social sciences: source-linked qualitative coding and human-reviewed interpretation; no mandatory numerical workflow.
- Other disciplines: compose the same capabilities; add adapters only with concrete use cases and validation.

## Execution and safety
Reuse browser-local numerical modules where appropriate. Any future remote runtime must be isolated, bounded, authenticated and explicitly authorized; no arbitrary shell in the existing web API. Version algorithms and dependencies; record parameters, seed where applicable, dataset revision and diagnostics. EYRA selects from allowed capabilities and interprets returned evidence; it does not fabricate computations or claim unavailable integrations. Keep owner-scoped access and existing write confirmation. No sensitive raw data in prompts by default.

## Acceptance and rollout
Use docs/release/current-product-acceptance-matrix.json as canonical inventory. For each product record exact commit, real task, positive/negative fixtures, authorization, accessibility, failure recovery and evidence links. Numerical capabilities require independent reference fixtures with declared tolerances and edge cases. New integrations require actual end-to-end verification. Preserve existing behavior with regression tests. Stage vertical slices behind controlled rollout; no production promotion without exact-SHA CI, authorized staging checks and rollback plan. Do not equate file presence with functional acceptance.

## First implementation milestone
Inspect current project context and tool contracts, then implement a minimal shared capability descriptor and validation tests against existing executable methods before adding new UI or engines. Resolve open Data Lab PRs #1526/#1527 against this design; do not automatically merge. No database migration or production changes in this ADR.

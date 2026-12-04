# Engineering acceptance addendum — 2026-12-04

## Candidate scope

Local branch: `codex/secure-xlsx-import-and-onboarding-polish`, based on `aade3fe6ed54b24f6e80932a6dc1b28fad84e1c5` (`main` at publication). This addendum records source changes and checks only. It does not claim hosted acceptance or authorize a Supabase migration.

## Product and route inventory

| Product surface | Existing route | Change in this candidate | Acceptance evidence |
| --- | --- | --- | --- |
| Personalized onboarding | `/home` | Connects the unused persona flow to Home, makes a LifeGoal optional, and allows skip; saves a completion marker to the owner profile. | Focused onboarding unit checks pass; SQL retry/owner assertions added. |
| Life Goals persistence | `/home`, `/life/goals` | Authenticated RPC serializes duplicate onboarding goal requests and returns the canonical owner-bound goal. | PostgreSQL integration and concurrent retry checks added; Docker unavailable in this workspace. |
| Universal Learning Search | `/workspace/search`, `/learn` | Adds owner-scoped full-text search for course and lesson text, and course/lesson deep links. | Search unit tests pass; SQL scope and bounds checks added; Docker unavailable. |
| Secure Excel import | Personal Tools route in product navigation | Adds bounded macro-free XLSX parsing, visible-sheet preview, cached formula values only, explicit preview, and confirmation before replacing an unsaved draft. | Four XLSX parser/UI tests pass. |
| Academic Supervision | `/collaboration/peer-review` | Adds first-revision validation, monotonic server numbering after deletion, and owner-bound idempotent submission receipts. | Focused unit checks pass; disposable SQL concurrency and recovery assertions added; Docker unavailable. |
| Appearance preferences | Public and authenticated surfaces; Settings | Uses the system theme on first visit and retains optional explicit light/dark controls in Settings. | Theme preference tests pass. Authenticated responsive screenshots were not captured in this run. |

No route was added. Existing `/activity` research activity history, device-scoped preferences, and independent document exports remain in the codebase; this candidate does not re-claim or re-validate their earlier acceptance.

## Verification matrix

| Check | Result | Evidence or blocker |
| --- | --- | --- |
| Import resolution, typecheck, lint, unit suite, production build and bundle ceiling | PASS | Local `npm run check`; 1,848 tests passed, 0 failed. The GitHub Build workflow also passed for the published candidate. Existing bundler warnings remain below the configured chunk regression ceiling. |
| Focused onboarding, XLSX, search, theme and supervision tests | PASS | 23 tests passed. |
| Migration plan integrity | PASS | 46 canonical local replay migrations; remote application remains unauthorized. |
| Disposable PostgreSQL replay and concurrency assertions | BLOCKED | Docker is not installed/available in this workspace; runner exited before starting a database. |
| Production Supabase changes | NOT RUN | No production data or migrations were changed. |
| Authenticated desktop/tablet/mobile inspection | BLOCKED | The available live browser session showed the public homepage only; no authenticated workspace session was available. |
| Vercel Preview for PR #805 | BLOCKED | The project has production-only Supabase variables, no branch-scoped Preview variables, and zero custom environments. A Git-linked deployment was created with the documented omitted-target Preview behavior, exact candidate SHA `45ecbf3735ff11a036931a95f1ebc0c0fce1b5fd`, and identity `dpl_7qzJ8B6ALrpnGyfK5hFAvU5RbvMD`; it ended `CANCELED` at the ignored-build step because staging Supabase values and verified staging identity were missing. No credentials or safe isolated database identity are available to satisfy the gate. |
| Deployment identity and runtime acceptance | NOT PASSED | No READY deployment exists for the exact candidate SHA, so runtime claims cannot be made. Production was not deployed or promoted. |

## Release status

Source checks are green, but this candidate remains unvalidated against PostgreSQL and an isolated hosted Preview. Do not merge the new migrations or close issues based on this local acceptance addendum. Preserve the existing production and staging safeguards until a free isolated Preview database identity is available.

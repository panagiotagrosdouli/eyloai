# EYLO premium evolution audit — 5 December 2026

## Baseline reviewed

- Latest repository `main` integrated for this continuation: `4ded05465c88e8c401de204c6c113e3bf7f8b0de` (5 December 2026; includes the compact product entry section, encoded research-query handoff, global command search handoff, document/pitch-deck save safeguards, and separate new-document creation/version acceptance).
- Public deployment: `https://eyloai.vercel.app/`, observed on 5 December 2026. The current landing is light-first, uses the navy/blue EYLO palette, and presents the existing three-tab Discover / Workspace / EYRA walkthrough. The captured 1440 × 768 browser view is in the review thread.
- The Phase 2 candidate is rebased directly on that `main` commit. No production service, database, authentication setting, or production alias was changed.
- Open PR metadata was checked. No open PR title matched landing, ecosystem, product-directory, brand, or theme work. The currently visible PR set includes recent researcher discovery and release-ledger work; this change stays in marketing/catalog code and reuses the established product directory.

## Identity and existing work to preserve

- Preserve the white/light and navy/night surfaces, EYLO blue accent, current wordmark, generous landing composition and product-specific visual distinctions.
- Keep the current headline, public research entry point, audience positioning and three interactive preview states.
- Keep the landing’s illustrative-only disclosure: example project sources are user-recorded and not AI-verified.
- Retain the existing theme preference, focus treatment, mobile navigation, skip link, reduced-motion rules, authentication boundaries, product routes and sign-in controls.
- The public page, authentication surfaces and authenticated workspace already have separate design evidence and browser regressions. The existing public-theme and company-landing reviews are dated 14 November; authenticated EYLO/EYRA evidence is dated 20 November. These are useful design records, not proof of current hosted authenticated behavior.

## Public route inventory

The current router includes the landing (`/`), curated product directory (`/products`), guide (`/start`), plans (`/plans`), contact (`/contact`), company pages (`/company` and `/company/:section`), public discovery (`/discover` and `/search`), public researchers (`/academics` and `/find-researchers`), careers (`/careers`), and the login, registration, recovery and auth-callback routes. Protected product routes remain behind the existing `ProtectedRoute` and workspace shell.

## Product inventory

The signed-in tool directory is the source for this inventory. It combines its direct workflows and registered product tools into 71 catalog entries. The public marketing view is a deliberately curated filter over that shared catalog: nine experiences appear in the landing overview, and an established-workflow subset is available through the searchable `/products` route. The signed-in `/tools` directory retains all 71 entries. Labs, internal, administrative and role-gated items are not promoted publicly. Public discovery, researcher and career experiences link to their public entry points where supported; account-scoped workflows invite visitors to register.

| Existing directory category | Products |
| --- | --- |
| Research | Research journey; Organize my thesis; Understand a scientific paper; Discovery history; For you; Research landscape; Impact review; Research discovery; Literature review protocol; Research gap finder; Research Data Lab; Knowledge graph; Find researchers |
| Workspace | Create document; Search my workspace; Time tracker; Tasks and priorities; Goals; Habits; Activity history; Idea workspace; Notifications; Profile; Task workflows; Projects; Library; Notes; Files; Meetings; Calendar; Spaces; Skills; Interview Simulator; Spreadsheets; Workflow Builder; Studio; Methodology Coach; Research Ethics; Conference Hub; Smart Forms |
| Learning | Make a study plan; Study planner; Learn; Flashcards; Quiz generator |
| Funding | Research careers; Open challenges; Funding and calls; Grant workspace; Opportunity review |
| Collaboration | Team planner; Teams; Connect; Community; Feedback; Peer Review Workspace |
| Specialized tools | Executive briefing; Scenario planner; Professional path; Voice workspace; Pitch deck builder; Institution analytics; Settings; Plans and access; Memory; Translate; Admin Operations; Self-Healing; Offline; Business Intelligence; API & Developer Hub |

EYRA also has a first-class public preview tab, a signed-in command-center experience and supporting research components. The directory’s `Specialized tools` category is intentionally preserved as the existing application taxonomy; the public preview continues to show EYRA separately.

## Brand assets and refinement concepts

Original assets remain unchanged in `public/brand/`. EYLO has light, dark, stacked and alternate SVG lockups plus PNG artwork. EYRA’s current hero artwork is a 1024 × 683 raster showing the orbital symbol and gradient wordmark on a dark field. The first reviewable vector alternatives are in `docs/design/logo-prototypes/`; neither they nor any other logo changes have been applied to the application or master assets.

These are review concepts only; they are not replacement artwork:

| Brand | Concept | Refinement direction |
| --- | --- | --- |
| EYLO | E1 — optical alignment | Keep the current angular symbol and wordmark; refine only spacing, stroke balance and optical centering across the existing light/dark lockups. |
| EYLO | E2 — compact lockup | Preserve the mark, but test a tighter horizontal version and a symbol-only small-size export for compact navigation and app icons. |
| EYLO | E3 — editorial stack | Retain the current stacked direction and tune its clear space and baseline for narrow/mobile use. |
| EYRA | R1 — orbital wordmark | Preserve the orbital symbol and EYRA letterforms; create a crisp vector lockup with reduced bloom and more predictable small-size contrast. |
| EYRA | R2 — compact symbol | Simplify the existing orbit into a legible single-color small-size mark while retaining its nested orbital identity. |
| EYRA | R3 — paired lockup | Align the orbital mark and wordmark for light and dark surfaces; keep the “The Intelligence Behind EYLO” descriptor for larger placements only. |

Recommended direction for later owner review: E1 for EYLO and R1 for EYRA. First confirm those directions before changing master assets or favicons.

## Execution ledger

| Work | Status | Evidence / boundary |
| --- | --- | --- |
| Audit existing identity, routes, catalogs, and current controls | Complete | Repository audit above; original production assets preserved |
| Extract one canonical 71-entry catalog | Complete | `src/lib/product-directory.mjs`; `/tools` retains the full catalog |
| Curated landing overview and public searchable directory | Implemented; browser review pending | Landing features six routes sourced from the shared 71-entry catalog; `/products` filters that same catalog to 46 public-facing entries; restricted and `/labs/` items excluded |
| Product walkthrough with real screens | Implemented; screenshot review pending | Discover, Workspace and EYRA tabs use repository screenshots from synthetic fixtures; sample-data disclosure is visible, no private workspace data is embedded |
| EYLO E1 and EYRA R1 review vectors | Complete for review | `docs/design/logo-prototypes/`; no production logo asset replaced |
| Authentication journey | Implemented; browser review pending | Login, registration and recovery share a responsive Explore → Organize → Continue panel; existing Supabase handlers and onboarding preferences remain unchanged |
| Authenticated Home and shared workspace styling | Implemented; browser review pending | Reduced background effects and card shadows, retained day/night tokens and existing Home data/actions |
| EYRA presentation | Implemented; browser review pending | Dialog surfaces are calmer; existing composer, citation rendering, source cautions and action authorization remain unchanged |
| Other authenticated application routes | Existing shared visual layer retained; not individually restyled in this continuation | Main branch already applies shared page typography, navigation, focus and surface tokens; route contracts remain unchanged |
| Chromium screenshot execution | Earlier artifact available; latest-main rerun pending | Prior Playwright Chromium run captured 21 synthetic-fixture screenshots. An earlier exact-head browser-auth run exposed a stale new-document button expectation; latest `main` now verifies “Create document” separately from immutable version saves. Current-base screenshots and full browser acceptance remain pending |
| Visual review of screenshots | Partial; current-head acceptance pending | Reviewed Home desktop light, EYRA mobile light and Literature Review mobile from artifact 15932026445. Home hierarchy is clear; EYRA is usable at phone width, and the dense review protocol remains readable but compact. These screenshots predate the latest-main rebase and do not constitute visual acceptance |
| Vercel Preview and hosted responsive review | Blocked by configured staging safety gate | No isolated verified Supabase staging identity/branch variables; gate not bypassed |
| Merge or production promotion | Not authorized | Explicitly out of scope |

The landing overview does not enumerate every route. The public directory has task search, category filters, workflow counts, and honest public/account labels; authentication and protected route contracts are unchanged.

## Review boundaries and remaining verification

- `npm run check` passed after rebasing and consolidating the product overview: local-import validation, both TypeScript projects, ESLint, all Node tests, the production build and chunk-budget check. Vite reports dependency-annotation and mixed-import warnings while staying within the configured chunk regression ceiling.
- The live public landing was observed before implementation. The available screenshot artifact is from an earlier candidate; its mobile viewport test correction is on this branch. Current-head browser evidence is still required before visual acceptance; production must not be promoted from this branch.
- The local `npm run test:e2e:landing` did not reach the page because Playwright’s headless-shell binary is missing. `/usr/bin/chromium` resolves to an unavailable `/usr/lib/chromium/chromium`, and installing the pinned Playwright Chromium returned HTTP 403 from its CDN. GitHub Actions has Chromium available; current-base acceptance is rerunning with synthetic fixtures, not a live authenticated account or Vercel Preview.
- No authenticated live account was used, no customer records were read, no auth form was submitted, and no RLS or two-account acceptance is implied by this audit.
- The signed-in directory retains security- or account-scoped tools. The public allowlist excludes internal, administrative, experimental and role-gated workflows; account-only items shown publicly reveal no private records and route to registration.
- Accessibility and performance claims remain limited to repository checks and the existing design evidence. This change is not a WCAG 2.2 AA certification or a Core Web Vitals measurement.

## Phase 2 follow-up — 5 December 2026

- Screenshot review of the available Chromium artifact found that the first-visit appearance chooser covered part of the Workspace preview and funding card. The landing no longer opens that chooser automatically; the existing header theme toggle remains available. The authenticated Home preference panel remains skippable.
- Updated the landing browser assertion to expect the rendered “Explore the EYLO ecosystem.” heading and to ensure no forced appearance chooser obscures first visit. `node --check` and targeted ESLint passed after this test change. The full `npm run check` passed after the landing change, including 1,863 Node tests and the production build/chunk budget.
- The inspected Chromium artifact (run `47521877297`, artifact `15933068295`) predates this follow-up and was captured from synthetic data. Its visual review found clear Home hierarchy, a usable EYRA mobile layout, and a dense but readable Literature Review mobile form. These are review observations, not current-head acceptance.
- The new PR head has no GitHub Actions run recorded yet. Local Chromium remains unavailable, and the Vercel check remains blocked by the build-rate limit. Current-head browser screenshots and hosted authentication/provider/RLS acceptance are therefore still pending; no deployment or production change was made.

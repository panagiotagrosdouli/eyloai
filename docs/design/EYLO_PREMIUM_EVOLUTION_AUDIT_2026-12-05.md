# EYLO premium evolution audit — 5 December 2026

## Baseline reviewed

- Repository `main`: `5949157848efbf672d60a50765b8bbbb93dcfd5a` (4 December 2026).
- Public deployment: `https://eyloai.vercel.app/`, observed on 5 December 2026. The current landing is light-first, uses the navy/blue EYLO palette, and presents the existing three-tab Discover / Workspace / EYRA walkthrough. The captured 1440 × 768 browser view is in the review thread.
- The new branch is based directly on that `main` commit. No production service, database, authentication setting, or production alias was changed.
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
| Curated landing overview and public searchable directory | Implemented; browser review pending | Landing features nine workflows; `/products` filters the shared catalog to 46 public-facing entries; restricted and `/labs/` items excluded |
| EYLO E1 and EYRA R1 review vectors | Complete for review | `docs/design/logo-prototypes/`; no production logo asset replaced |
| Authentication and EYRA visual refinements | Implemented; browser review pending | Calmer form canvas/card; reduced EYRA dialog blur and gradients; auth, citation and action contracts remain unchanged |
| Optional onboarding and remaining authenticated product routes | Not yet changed in this phase | Existing preference flow, application layouts and route behavior remain intact |
| Browser visual review of this exact branch | Pending | CI browser run is the supported Chromium path; current local host lacks the configured Chromium binary |
| Vercel Preview and hosted responsive review | Blocked by configured staging safety gate | No isolated verified Supabase staging identity/branch variables; gate not bypassed |
| Merge or production promotion | Not authorized | Explicitly out of scope |

The landing overview does not enumerate every route. The public directory has task search, category filters, workflow counts, and honest public/account labels; authentication and protected route contracts are unchanged.

## Review boundaries and remaining verification

- Local `npm run check` passed against this implementation: imports, both TypeScript projects, ESLint, all 1,858 Node tests, and the production Vite build/chunk budget. Vite emitted existing dependency annotation, mixed import and large-chunk warnings; the build completed and stayed below the repository's configured regression ceiling.
- The live public landing was observed in a browser before implementation. A post-change browser artifact from the exact branch head must be inspected before calling this visually verified; production must not be promoted from this branch.
- The local landing browser suite could not launch because `/usr/bin/chromium` points to a missing `/usr/lib/chromium/chromium` executable. GitHub Actions installs Playwright Chromium and runs the browser suite against the built app, but its artifact is synthetic-fixture evidence, not a live authenticated account or Vercel Preview.
- No authenticated live account was used, no customer records were read, no auth form was submitted, and no RLS or two-account acceptance is implied by this audit.
- The signed-in directory retains security- or account-scoped tools. The public allowlist excludes internal, administrative, experimental and role-gated workflows; account-only items shown publicly reveal no private records and route to registration.
- Accessibility and performance claims remain limited to repository checks and the existing design evidence. This change is not a WCAG 2.2 AA certification or a Core Web Vitals measurement.

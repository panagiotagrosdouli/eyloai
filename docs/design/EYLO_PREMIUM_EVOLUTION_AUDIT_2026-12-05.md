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

The current router includes the landing (`/`), guide (`/start`), plans (`/plans`), contact (`/contact`), company pages (`/company` and `/company/:section`), public discovery (`/discover` and `/search`), public researchers (`/academics` and `/find-researchers`), careers (`/careers`), and the login, registration, recovery and auth-callback routes. Protected product routes remain behind the existing `ProtectedRoute` and workspace shell.

## Product inventory

The signed-in tool directory is the source for this inventory. It combines its direct workflows and registered product tools into 71 catalog entries. The public ecosystem section reuses this same data and category search instead of maintaining a second marketing catalog. Some entries are access-controlled or need account context; the public view labels those as workspace apps and routes visitors to registration. Public research discovery, researchers and careers link to their already-public entry points.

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

Original assets remain unchanged in `public/brand/`. EYLO has light, dark, stacked and alternate SVG lockups plus PNG artwork. EYRA’s current hero artwork is a 1024 × 683 raster showing the orbital symbol and gradient wordmark on a dark field. No logo asset has been replaced or generated in this pass.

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

## This implementation pass

- Extract the authenticated catalog data and intent matcher into `src/lib/product-directory.mjs`; the existing `/tools` directory uses the same shared data and keeps its current UI.
- Add a public, searchable category browser to the landing with a compact initial view, honest public/workspace labels, and category and empty states.
- Add the product section to public navigation and the platform footer. The existing public research, registration and protected workspace routes remain the destination contracts.
- Extend the landing browser regression to cover search, category filtering, the empty state and the full-directory control.

## Review boundaries and remaining verification

- The live public landing was observed in a browser before implementation. A post-change hosted preview must be visually reviewed before merging; production must not be promoted from this branch.
- The local landing browser suite could not launch because `/usr/bin/chromium` points to a missing `/usr/lib/chromium/chromium` executable. The suite itself did not reach the page. A Vercel preview browser pass is therefore required for visual confirmation and responsive checks.
- No authenticated live account was used, no customer records were read, no auth form was submitted, and no RLS or two-account acceptance is implied by this audit.
- The registered catalog includes security- or account-scoped tools by name only, as the existing signed-in directory already does; the public cards reveal no private records and route these entries to account registration.
- Accessibility and performance claims remain limited to repository checks and the existing design evidence. This change is not a WCAG 2.2 AA certification or a Core Web Vitals measurement.

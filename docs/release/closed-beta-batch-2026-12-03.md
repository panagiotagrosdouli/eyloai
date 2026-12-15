# Closed Beta execution checkpoint — 2026-12-03

This checkpoint covers the first integration batch, not a launch authorization.
The checked baseline was `957ed32032bed93f99ea5606e58a4cd24da56986`.
GitHub confirmed #743–#751 merged and [Product Quality](https://github.com/panagiotagrosdouli/eyloai/actions/runs/47135784254)
passed on that baseline. Vercel's public manifest and deployment status matched
that SHA at the initial check. Baseline evidence is not evidence for this batch.

## Changes in this batch

- **Learning:** Opening an already completed lesson now reviews it without
  resetting the saved completion receipt. Reopen remains an explicit action.
  The new Chromium regression reproduced a 100% to 0% drop on the unpatched
  source and passed the review, reopen and recompletion journey on the fix.
- **Research Library:** Distinguish Crossref's incoming `updated-by` notices
  from outgoing `update-to` references. A notice DOI is not treated as a
  retracted article, and a missing notice is not proof of scientific validity.
  The citation tests cover full and partial retractions and directionality.
- **Release evidence:** Match hosted reports to the independently verified,
  immutable Preview deployment ID, not only to a code SHA and project. A
  rebuild of the same commit requires new hosted evidence. Keep the submitted
  outcome separate from the compatibility verdict. No deployment, database
  mutation, authentication policy change or payment is performed by the gate.

## GitHub integration

The initial inventory covered 136 open PRs and 686 remote branch tips at the
baseline. [#521](https://github.com/panagiotagrosdouli/eyloai/pull/521) was closed
without merging: all five paths it changes are byte-for-byte identical to
main. Its branch was retained. Ancestry and touched-path comparison are triage
only, not proof that other open PRs are redundant or merge-ready. Preserve
distinct product changes and review overlap, exact-head CI and deployment
effects before merging. Do not bulk-delete branches.

## Validation and resume point

- Run `npm run check` against the proposed head and link its exact GitHub
  checks in the PR. Run `npm run test:e2e:library` and
  `npm run test:e2e:learning` with Chromium and synthetic fixtures.
- The previous exact-head local replay-plan and reconciliation-manifest checks
  validated the repository records only. No Docker or Supabase CLI was
  available on the workstation. Use the existing GitHub disposable Supabase
  workflow for synthetic replay, backup/restore and upgrade verification.
- Resume hosted acceptance only after the staging database and immutable
  Vercel Preview are independently identified and owner-confirmed. Use two
  disposable accounts and record registration/recovery, persistence, access
  isolation, Storage and EYRA behavior on that deployment. Do not reuse the
  live database, change migration history, or use live payment credentials.
- `npm run release:readiness` with the repository template remains a
  deliberate **NO-GO**. Closed Beta, Public Beta and Commercial Production
  are not approved by green fixture tests or a live URL. Scientific and
  legal/pilot evidence also remains separate from automated checks.

## Third workstream after the Preview build limit

- A two-request identity probe checks the browser manifest and server SHA
  without sending a query to scholarly providers. It correctly reported
  `957ed32` still deployed when expecting `72f7c67`. Both files agreed on the
  older SHA. GitHub's Vercel statuses for #753 and #754 reported the free build
  limit. This does not establish why a specific production rollout is absent.
  Do not repeat deployment attempts while the limit applies.
- Data Lab regressions recovered Pearson `r = 1` for exactly affine
  high-offset inputs and sample standard deviation `1` for consecutive
  representable values. The previous code produced approximately `0.9`
  and `1.2247`, respectively. These are deterministic numeric fixtures, not
  external scientific or healthcare validation.
- Chromium reproduced the command palette leaving background navigation
  exposed as accessible, then verified that the corrected dialog hides it,
  keeps Tab navigation inside, restores focus on desktop and mobile dismissal,
  and sends focus to the selected destination. The same browser test runs in
  the existing Product Quality workflow.
- Two local multilingual fixtures passed 38 checks for request and language
  policy. No real model language performance or independent scientific
  acceptance is claimed by this checkpoint.

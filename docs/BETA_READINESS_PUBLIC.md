# Beta readiness status

As of 2026-12-03. This report is safe for the publication branch and records only local synthetic checks. It is not a production schema or hosted security attestation.

## Exact evidence

- Source code and workflow changes evaluated: local commit `8b65a83` (`fix: harden account-switch workflows and beta acceptance`), based directly on `main` commit `0bfa598e4e2454c8be89d2895befc2a4ed9f9b67`.
- `npm run check`: **VERIFIED** — 1,623/1,623 Node tests, import check, both TypeScript projects, ESLint, production build, and the configured JavaScript bundle ceiling passed in the isolated worktree.
- `npm audit --omit=dev --audit-level=low`: **VERIFIED** — zero production dependency advisories reported.
- `npm run db:reconcile-manifest`: **VERIFIED** — the local reconciliation manifest validates. This does not establish hosted schema equivalence.
- `npm run db:review-plan`: **VERIFIED** — the local plan validates and explicitly does not authorize or verify remote migration application.
- `npm run release:readiness`: **FAILED / NO-GO by design** — exact-head CI evidence, hosted identity and isolation checks, UX and operational evidence, and human/legal review are not recorded for this commit.
- Deterministic relevance benchmark: **VERIFIED** on the existing local benchmark corpus (5/5 cases in the prior verified baseline); this is not human evaluation.
- Exact-head GitHub Actions for this commit: **BLOCKED** until the sanitized branch can be published. No CI link is claimed here.

## Migration and database

The repository now has a disposable GitHub-hosted Docker workflow pinned to Supabase CLI 3.4.0. It requests clean local replay, checks the local migration ledger, uses synthetic-only backup and restore, and exercises an upgrade from a reviewed local migration prefix. The workflow has not yet run on the sanitized commit.

The local environment used for this report has no Docker daemon or Supabase CLI. No hosted database was changed. Equivalence with a hosted schema, hosted Auth, Storage, grants, policies, triggers, constraints, indexes, extensions, and the exact recovery history remains **BLOCKED** pending an authorized isolated environment and review. No migration-history repair is authorized by this report.

## Browser and application acceptance

The Playwright package is lockfile-resolved, and the existing GitHub Actions runner successfully installed its matching Chromium on a prior PR run. A historical learning integration run failed at habit check-in: the expected completion notice did not appear after a successful UI click. The test now reports an application alert when that flow is rejected, but the diagnosis and fix are **BLOCKED** on a fresh browser run of this commit. No timeout was increased.

The Product Quality workflow now stores screenshots from selected real-browser application journeys using synthetic HTTP fixtures as a one-day Actions artifact. These images, if produced, are UI evidence only and do not prove local database integration or hosted RLS. No screenshots were produced for this commit, and `docs/screenshots/` is intentionally empty; no image is represented as verified evidence. Screen recordings were not produced.

## Security and evaluation

- Account-switch checks after atomic team-invite, project-creation, and recurring-task RPCs, together with focused regression tests: **VERIFIED locally**. Hosted two-account authorization remains **BLOCKED**.
- Production dependency audit: **VERIFIED** at zero advisories. Application security is **PARTIAL**; this is not a claim of zero application vulnerabilities.
- Human annotation format, protocol, validation, aggregate quality metrics, and inter-rater agreement code: **VERIFIED by local tests**. The bundled annotation is explicitly synthetic and rejected by the human evaluator. Genuine human evaluation: **BLOCKED / awaiting independent human input**.
- Screenshots, model/provider safety, hosted rate limits, production secrets, billing, and cross-user memory behavior have not been independently accepted for this commit.

## Pull requests and publication

The open PR count was refreshed through both oldest-first and newest-first GitHub search result windows: **142 open PRs**. The prior local audit classified these conservatively; this public-safe branch does not copy confidential audit findings. PR #705's three non-owner RLS probe changes are already present on `main`; PR #740's merged behavior is covered by the local check. PR #738 remains unresolved against current `main`; the current conservative classifier is retained pending exact-head corpus tests. Useful post-RPC account-switch checks from #739 were reimplemented in this branch; its historical browser failure is described above.

The initial source/workflow commit contains the 22-file reviewed implementation; the readiness report is a separate sanitized documentation change. The full local branch history is rooted at the recorded `main` commit and contains no recovery-branch commits. Publication scans found no migration SQL, recovered production artifacts, database dumps, project references, or credential-like values. The sanitized branch remains local because GitHub push credentials were unavailable. The rejected sensitive branch was not pushed or recreated through another mechanism. No pull request was opened.

## Release decisions

| Target | Decision | Evidence boundary |
|---|---|---|
| Local development | **GO** | Local install, checks, unit tests, build, and deterministic benchmark pass. |
| Internal testing | **NO-GO** | No working local Supabase/browser integration on this host and no exact-head GitHub run. |
| Closed beta | **NO-GO** | Hosted schema equivalence, authenticated two-user isolation, account workflows, operations, and human evaluation remain unverified. |
| Public beta | **NO-GO** | Closed-beta gates plus privacy, support, accessibility, provider reliability, and user-facing evidence remain outstanding. |
| Commercial production | **NO-GO** | Production schema reconciliation, security acceptance, operational recovery, legal review, monitoring, and owner authorization are absent. |

## Required next actions

1. Publish only the sanitized branch through the authorized repository workflow; preserve the separate local migration-recovery branch.
2. Run exact-head quality, browser, and isolated Supabase workflows; investigate the habit completion response from the browser diagnostic.
3. Review any generated synthetic screenshots and associate them with the exact tested commit before copying them into `docs/screenshots/`.
4. Complete local/authorized staging schema comparison and human two-account tests before proposing any remote migration repair.
5. Obtain independent human labels using the documented EYRA protocol.

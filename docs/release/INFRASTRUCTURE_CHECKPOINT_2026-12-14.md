# Launch infrastructure checkpoint — 2026-12-14

**Decision: NO-GO.** Read-only provider metadata and a targeted native local test, not a hosted acceptance run or production authorization.

## Exact observed candidate and CI

Main at observation: `225efad805e1a4ecc6d92a58ef499a46ab3333fc` (merge PR #988).
- [Build](https://github.com/panagiotagrosdouli/eyloai/actions/runs/49249262227): FAILURE. Imports job 151514904409 started 08:58:04 UTC and completed 08:58:05 UTC; runner name empty; zero steps. Build job 151514925282 SKIPPED.
- [EYLO Quality Gate](https://github.com/panagiotagrosdouli/eyloai/actions/runs/49249262182): FAILURE; verify job 151514904019, empty runner and zero steps.
- [Product quality](https://github.com/panagiotagrosdouli/eyloai/actions/runs/49249262237): FAILURE; build-and-benchmark job 151514905007, empty runner and zero steps.
- [GitHub Pages](https://github.com/panagiotagrosdouli/eyloai/actions/runs/49249262272): FAILURE. No independent job-level diagnosis for this workflow in this checkpoint.

This is evidence of failure before recorded runner steps, not an observed import, dependency, compilation or assertion error. Cause remains unconfirmed. Do not mark checks green or disable gates to work around it. Owner should inspect Actions usage/billing, runner availability, account/repository restrictions and platform notices, then rerun the exact reviewed candidate. Earlier reruns also failed before recorded steps.

## Production deployment provenance

Vercel alias eyloai.vercel.app points to deployment `dpl_CHeuR5JyXAqoNHc8o9YX9SxYnWNX`, READY, production, Git commit `85d9a26b471da86e80e0ca38d7a3312ef2bc6669`.
GitHub compare reports candidate main 13 commits ahead and zero behind this deployment. Vercel deployment query filtered by candidate SHA returned zero records. READY is deployment metadata, not proof of working routes, authenticated journeys or payment flows. No promotion or deployment requested by this checkpoint.

## Staging

Connected Supabase project eyloai is ACTIVE_HEALTHY. The only returned branch is main, MIGRATIONS_FAILED. The other project, job, is INACTIVE and not authorized for reuse. No owner-confirmed isolated staging project or corresponding preview is established. Previous provisioning limits are documented in [#573](https://github.com/panagiotagrosdouli/eyloai/issues/573); those prior cost/plan observations are not a fresh quote. Do not unpause, delete or repurpose job, upgrade a plan, or mutate production. Obtain explicit owner decision and current cost confirmation if needed.

## Targeted native local evidence

Reconstructed only the two exact committed files from GitHub source and verified their Git blob hashes using git hash-object:
- src/lib/billing-contract.mjs: bfb39abba21ea842eaa9fc0f59aad172cbd8c962
- tests/billing-contract.test.mjs: 86c176168ead4d599672fd20d74b998e4e3a995b

Executed `node --test tests/billing-contract.test.mjs` with Node v22.16.0 in a temporary directory: 5 passed, 0 failed, 0 skipped. Native Node assertion/test modules; no dependency installation, React build, CI workflow, real Stripe request, Supabase write or network acceptance. CI uses Node 24, so this is not CI-equivalent. Earlier isolated JavaScript scenario passes are not full-suite certification. Do not count this rerun as five additional distinct tests.

## Recovery order

1. Owner restores Actions runner execution and confirms an exact-head Build, Product quality and EYLO Quality Gate pass. Run import, lint, typecheck, complete tests and build, not only isolated unit tests.
2. Owner chooses a genuinely isolated Supabase staging project; confirm project identity, approved cost, migration reconciliation and matching Vercel Preview. No bypass of preview identity guard.
3. Execute existing hosted two-account Auth, RLS, Storage, Projects, EYRA, scientific retrieval/citation, funding, UX, privacy and Stripe test-mode acceptance. No live payment or production writes inferred.
4. Record sanitized evidence against a single candidate SHA using market-readiness-evidence.json and existing release runbook. All 15 checks in the observed ledger remain NOT_RUN; target remains unconfirmed.
5. Owner reviews legal/pilot and operations evidence, and separately authorizes a production release only if all required gates pass. Confirm rollback and post-release smoke checks.

See [Launch gate](../LAUNCH_READINESS_GATE.md), [Market readiness runbook](MARKET_READINESS_RUNBOOK.md), [launch blocker tracker #159](https://github.com/panagiotagrosdouli/eyloai/issues/159). This checkpoint changes no runtime or acceptance status. Reverify SHA and deployment at the next release attempt.

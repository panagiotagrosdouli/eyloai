# EYLO AI technical audit

**Review date:** 2026-11-30  
**Repository:** `panagiotagrosdouli/eyloai`  
**Reviewed head:** `d85383039e2eb72336c1cc3a3b58f92cafe58db3` (`main`)  
**Review type:** Repository tree, CI state, package scripts/configuration, and current audit/readiness documentation review. This is a baseline desk audit, not a full source-code, hosted application, database, accessibility, penetration, or scientific evaluation.

## Executive assessment

**Release decision: NO-GO for external pilot, public beta, or paid release on the evidence reviewed.** The latest commercial readiness review dated 2026-11-28 classifies the supported mode as internal development. It records missing hosted two-account isolation, authenticated provider-backed EYRA acceptance, researcher-reviewed scientific evaluation, and end-to-end hosted persistence evidence. This is an evidence gate, not proof that those workflows currently fail.

No new P0 code defect was confirmed in this scoped review. The repository has substantial existing implementation and CI coverage. Production readiness remains blocked by unverified hosted and scientific acceptance, and by a documented database migration-history hazard. Do not interpret the absence of a newly confirmed code defect as a clean security or release certification.

## Baseline inspected

- GitHub reports `main` at `d85383039e2eb72336c1cc3a3b58f92cafe58db3`, merged from PR #698 on 2026-11-30.
- The recursive repository tree contains 1,294 entries. The reviewed inventory includes 12 `api/` handlers, 27 `server/` entries, 42 SQL migrations, 324 test-named source files, and 9 GitHub workflow files.
- `package.json` defines import checks, TypeScript checks, lint, Node tests, build/chunk checks, retrieval and EYRA benchmarks, release probes, and several browser workflow scripts.
- GitHub Actions for the reviewed main head: **Build succeeded** (run 46418634101) and **Product quality succeeded** (run 46418633998). These are CI results for that commit, not tests run in this review and not hosted acceptance.
- The committed `.env.production` contains only the public client Supabase URL and anon-key variable names; no server secret was identified in its inspected key/value shape. Values were not reproduced. Supabase authorization still requires live RLS verification.
- Existing technical, security, discovery, scientific-quality, RLS, and commercial-readiness records were reviewed, including `docs/EYLO_NEXT_GENERATION_AUDIT_2026-11-21.md`, `docs/release/EYLO_COMMERCIAL_READINESS_2026-11-28.md`, and `docs/release/SUPABASE_APPLIED_SQL_RECONCILIATION_2026-11-20.md`.

## Prioritized findings

| Priority | Finding and evidence | Status | Affected files / systems | Acceptance criteria |
| --- | --- | --- | --- | --- |
| P0 | No new P0 defect confirmed in this scoped documentation/configuration review. This does not establish that the codebase has no critical defects. | Verified within scope | Scope of this audit | Complete the source-level and authorized hosted reviews below before changing the release decision. |
| P1 | External release remains unsupported by current acceptance evidence. The 2026-11-28 readiness record sets internal development as the highest evidenced mode and lists hosted two-account RLS, persistence, live EYRA completion, and independent claim review as incomplete. | Blocked on owner-approved test environment/accounts and evidence | Auth, Supabase, projects/library, EYRA | On an identified staging environment, complete the documented synthetic two-account workflows; record source/claim review and persisted reload/export results against a named commit. Keep production release disabled until reviewed. |
| P1 | Migration history has a documented divergence and historical replay-order hazard. The 2026-11-20 reconciliation reports one applied migration differing from the local file and explains that replaying the local security-hardening migration against the legacy pre-bridge profile schema references a missing column. | Open; no production repair authorized | `supabase/migrations/*security_hardening.sql`, migration history, Supabase branches | Reconstruct exact applied SQL and version mapping; validate on disposable approved staging from the relevant legacy schema; review grants/RLS and migration ordering. Do not replay, rename, repair, or apply production migration history as a shortcut. |
| P2 | The machine-readable repository inventory is stale relative to the reviewed head: `docs/integration/repository-inventory-current.json` identifies source commit `f48e8430d49085384aa1b8a25565806329134090` and audited main `efbb07251ffced13ff3fabf6d1ee83eabad3129a`, while reviewed main is `d85383039e2eb72336c1cc3a3b58f92cafe58db3`. | Open | `docs/integration/repository-inventory-current.json` | Regenerate the inventory from a named current commit, record its scope and exclusions, and verify the output in CI or a reproducible script. |
| P2 | This review could not run the repository validation commands because a checkout with source files and dependencies was unavailable in the execution workspace. The latest main CI build and product-quality workflows succeeded, but the requested local baseline and live behavior are not independently reproduced here. | Open | Repository validation and deployment | Use a source checkout to run `npm ci`, `npm run check:imports`, `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`; record each actual result. Run owner-authorized staging checks separately. |
| P3 | Competitive positioning, full route-by-route visual review, manual accessibility, performance measurements, and broader funding coverage were not reassessed in this baseline. Existing protocols and prior evidence should be refreshed against a named candidate rather than treated as current verification. | Pending | Product/UI, retrieval, funding, accessibility, performance | Follow the protocols in the roadmap and attach dated evidence before making product-quality or comparative claims. |

## Scope limits

The source tree was enumerated through the connected GitHub repository interface, and selected baseline, configuration, inventory, CI, security, scientific-quality, database-history, and readiness documents were read. This review did not read every source file; execute application code; inspect private deployment configuration; query a Supabase database; inspect production logs; test live authenticated user accounts; or review real user data. No database changes, deployment, or production mutation was performed.

## Recommended next actions

1. Preserve the no-go decision until the P1 hosted and migration-history gates have evidence.
2. Obtain an owner-approved staging target and synthetic test accounts; perform read-only identity checks before any database test.
3. Reproduce the required local validation from a source checkout and add only fixes tied to verified defects.
4. Refresh the repository inventory at the reviewed head.
5. Continue through `docs/EYLO_MASTER_ROADMAP.md` in dependency order and update this register with named evidence.

## Review records

- Implementation changes in this audit cycle: documentation only; no runtime code or database changes.
- Tests run by this review: none. Latest main CI results are recorded above and linked from GitHub Actions.
- Deployment/merge to production: none.
- Pull request: to be added after the audit and roadmap documents are committed on the dedicated branch.

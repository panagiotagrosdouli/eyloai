# Hosted schema contract preflight — 2026-12-15

Audited repository main: `2c1b0ebfb81fe6faa56bc85e26c2ad5cfda3060c`. Evidence: [JSON](../release/evidence/2026-12-15-hosted-schema-contract.json). Read-only query: [SQL](../../scripts/hosted-schema-contract-preflight.sql). The existing `scripts/eyra-schema-readiness.sql` was also executed unchanged. Both queries read only metadata; no user records, DDL, grants, billing or migration-history changes. Reconciliation remains a NO-GO release dependency.

## Actual observations

- 3/28 selected named objects found; 25 not found by exact name. Equivalent indexes under different names and function bodies were not compared. This is not a complete schema diff.
- 2/7 exact RPC signatures found. Missing: accept_eylo_team_invite, complete_recurring_life_task, create_research_project_with_papers, remove_eylo_team_member, set_eylo_team_member_role.
- The four EYRA conversation/message/run/action tables exist with RLS enabled and no anon table privileges. Authenticated users have SELECT but no INSERT/UPDATE/DELETE on the run/action ledger; service_role has write privileges. Conversation snapshot RPC exists, security invoker, authenticated execute true, anon execute false. The historical expected EYRA migration versions are absent; restored schema can exist under different versions. Policy predicates and real request/receipt behavior remain unverified.
- Billing entitlement RPC exists at the expected signature; security invoker, service-role-only execute among the three checked roles. This does not prove that the December owner-binding implementation is deployed. No billing operation was invoked.

## Remediation batches (plan, not authorization)

| Batch | Repository migration(s) | Observed gap | Acceptance before production |
|---|---|---|---|
| A: ledger, existing functions, historical reconciliation | 20261113/20261115 EYRA migrations and existing restore versions | Existing tables and snapshot; recorded version mismatch | Compare SQL fingerprints and policy/constraint/receipt contracts; no replay of restored tables; correct integration fixtures #1045; two-account staging tests. |
| B: atomic workflows | 20261130100000, 20261130113000 | Five exact RPC signatures absent | Test invitation acceptance, role updates/revocation, recurring tasks and project+paper transaction; reject foreign records; concurrency/rollback/replay tests. |
| C: memory | 20261202120000, 20261203220000 | Consent/preferences tables and functions absent | Reconcile open #1037/#1038/#1039; enforce explicit consent, expiry, owner isolation, deletion and revocation; no implicit enablement. |
| D: collaboration and supervision | 20261204150000, 20261204200000, 20261204210000 | Connection/request columns, revision counter, functions and indexes absent | Review old submissions, accepted connection checks, revision ordering and idempotent submission in disposable upgrade; reject cross-tenant access. |
| E: onboarding/search | 20261204170000, 20261204190000 | Onboarding and learning search RPCs and indexes absent | Test owner-scoped goals and search; verify index semantics, duplicate avoidance, language and pagination. |
| F: remaining indexes and account lifecycle | 20261204073400, 20261214212000 | Named indexes absent; peer FK column absent | Compare index definitions, exact FK actions and account deletion grants. Apply December 14 cascade migration only after its prerequisites pass. |
| G: billing/analytics | 20261201193000, 20261203123000 | Function names present; implementation version not established | Compare function bodies and grants, isolated Stripe test-mode webhook and institution role tests. No live payments. |

Earlier fingerprint report: `docs/release/supabase-migration-reconciliation-2026-12-02.json`. It must be refreshed against the exact current migration files and remote history. Do not repair migration history or blindly apply the 51 repo-only files. Provision isolated staging only with authorization; replay fresh and representative upgrade fixtures, capture schema/privilege diffs, and require explicit approval for any production change. No feature or deployment marked accepted by this report.

## Repeatability

Run the SQL with an authorized metadata-reading connection against the intended project, save its single JSON result, and compare the same exact identities with this baseline. Missing named objects are not automatically missing equivalent functionality. Follow up with signature, definition, policy and actual workflow checks. Do not use this SQL as a migration.

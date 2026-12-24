# Engineering audit — 2026-12-24

## Evidence and scope
Read-only GitHub, Vercel and Supabase inspection; no production changes. Observations are snapshots, not release certification.

- PR #1567: five successful GitHub workflows; dependency lockfile patch. Independent local execution not performed.
- CORS and recovery redirect hardening and regression tests were present on main.
- Supabase: 54/54 public tables had RLS enabled; 25 migration history entries; default branch MIGRATIONS_FAILED. No independently confirmed isolated staging project.
- Security advisor: leaked password protection disabled; five RLS-enabled tables without policies. Direct SELECT privileges for anon/authenticated and INSERT/UPDATE/DELETE privileges for authenticated were absent on all five. Do not add permissive policies merely to clear informational findings. RPC access remains unverified.
- Vercel sample of ten deployments: two READY production, eight CANCELED previews. READY is not acceptance evidence.
- EYRA system instructions contain scientific evidence classification, citation provenance, consent-gated memory and explicit write intent rules. Prompt instructions are not enforcement or empirical validation.

## Prioritized gates
1. P0: owner-confirmed isolated staging and migration reconciliation; no production credentials in previews.
2. P0: verify immutable preview SHA and hosted acceptance with disposable accounts.
3. P1: inspect privileged RPC grants and cross-account isolation; test read/write authorization and consent revocation.
4. P1: evaluate EYRA with synthetic multilingual prompt-injection, unsupported citation, false execution receipt and memory-consent cases. Record expected and actual outcomes separately; do not treat prompt inspection as a passing eval.
5. P1: review leaked-password protection availability and obtain approval for any hosted configuration or billing change.

## Release decision
NO-GO for new release until existing launch gates and owner approval are satisfied. No merge or deployment authorized by this document.

# EYRA queue proposal: disposable database acceptance

Status: **not executed in the current environment**. The queue SQL remains a
proposal under `docs/`, not an authorized migration.

## Run locally

From the repository root, with Python 3 and a working local Docker daemon:

```sh
python3 scripts/integration/test-eyra-queue-postgres.py
```

The runner uses the repository's existing PostgreSQL 17.6 image convention,
a uniquely named network-isolated container, synthetic identities, temporary
storage and cleanup. It does not accept a hosted database URL or use project
credentials. The image must already be available or Docker must be able to
retrieve it. Failure to start or any failed assertion is a failed preflight.

The test checks the proposal's RLS flag, service-only table grants, actual
denial of browser-role reads, composite request uniqueness, basic constraints,
foreign-key ownership existence, two independent sessions competing on the
same conditional update, explicit owner predicate, terminal state CAS and
account deletion cascade.

## What success would NOT establish

- The service role bypasses RLS; owner predicates in trusted code remain
  mandatory. There is intentionally no direct authenticated browser access.
- The SQL proposal does not enforce the entire transition graph or database
  clock lease rules. It does not by itself prevent an authorized service-role
  caller from making an invalid transition that satisfies table constraints.
- Real Supabase Auth/PostgREST, revocable grants, quota enforcement, durable
  result delivery and worker scheduling require separate acceptance.
- A single competing-claim test is not a comprehensive concurrency proof.

Do not generate or apply a production migration, enable queue feature flags,
or deploy a scheduler on the strength of this preflight alone. Review the
actual migration and staging environment independently. Existing CI failures
must be investigated without weakening quality gates.

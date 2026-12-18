# EYRA shared orchestration dependency waves

The existing checkpoint manifest now includes deterministic advisory dependencyWaves calculated from the validated owner-scoped DAG. Independent roots occupy the same wave; subsequent waves require all earlier prerequisites. Original order is retained within each wave. This does not change plan or request fingerprints, stored plan input, approval rules, tool allowlist or dispatch policy.

The waves describe possible ordering, not execution state. The existing receipt reconciliation remains authoritative for observed completion and uncertainty. Storage still does not permit dispatch; absence of a receipt cannot establish that a step never executed. No automatic replay, worker, hosted schema change or new agent runtime is introduced.

Handoff: PROMETHEUS owns checkpoint semantics; NEXUS/HERMES own isolated staging and durable reservation; AEGIS verifies owner scope and authorization; ATHENA consumes advisory wave metadata only after a supported API; ARISTOTLE verifies evidence and provenance; ARGUS independently tests dependency joins, failure and cancellation; ATLAS integrates against the existing canonical plan.

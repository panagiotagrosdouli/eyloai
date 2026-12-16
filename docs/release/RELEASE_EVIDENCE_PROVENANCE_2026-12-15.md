# Release evidence provenance hardening — 2026-12-15

Phase 0 / Master Prompt sections 159–162. The research-workspace release compatibility gate now rejects foreign GitHub repository run links, zero run IDs, date-only or timezone-less report timestamps, invalid calendar dates, non-string expected SHAs and impossible reviewed-query counts. Explicit ISO timestamps with offsets remain supported. This is a structural gate, not independent evidence attestation.

No hosted acceptance, production change, database migration or billing activation is recorded by this candidate. All existing launch gates remain mandatory. Native exact-head CI and owner review are required before merge. The canonical product matrix is unchanged because no product has newly passed acceptance.

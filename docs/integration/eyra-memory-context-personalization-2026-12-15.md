# EYRA memory, context and personalization — retrieval boundary

Base main `40260759f1a3fe76fb49a046d55b8a40aca96779`. Existing memory is explicitly consented, user-authored and lexically searched in English and simple token modes; this change does not add semantic embeddings. The memory tool now excludes expired results at consumption, rejects duplicate or malformed records, and preserves the explicit user-asserted-not-scientific-evidence label. Workspace context requires an exact owner and resource receipt before supplying project, paper or note fields. Personalization rejects sparse daily-mission arrays. No new privileges, hosted migration or production flag changes.

Verification: 11/11 Node tests passed locally on the six exact source/test blobs (git hash-object matched GitHub). The memory tool executor integration and full repository CI were not executed locally. Live owner isolation, consent revocation races, embedding retrieval, cross-project evidence linking and human scientific assessment remain unverified. No automatic memory extraction or cross-account memory sharing. Semantic indexing and cross-project retrieval need separate scoped design and acceptance; do not call them implemented by this PR.


## Exact-head CI follow-up

GitHub Quality Gate run 49525432111 on `84ae2bb4639d8d38bb4b7f8c81dea0c8eed7d3ac`: import checks, TypeScript and lint reached the Node tests; 2464/2470 tests passed, six failed, exit 1. Production build and PostgreSQL steps not reached. One failure in `tests/eyra-tool-history.test.mjs` used a project fixture lacking the newly required user_id field. Corrected its returned owner and assert the select projection; the production owner verification is unchanged. The four approval-ledger failures are baseline fixture mismatches from merged #1031, and the remaining discovery failure is covered by existing #1044. Full rerun required; no fresh CI pass claimed.

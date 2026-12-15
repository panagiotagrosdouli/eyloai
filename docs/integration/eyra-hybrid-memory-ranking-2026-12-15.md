# EYRA hybrid memory ranking — isolated candidate component

Base main `2c1b0ebfb81fe6faa56bc85e26c2ad5cfda3060c`. Adds a pure bounded ranking component for already-authorized lexical candidates and precomputed, same-model vectors. Reciprocal rank fusion (k=60), stable tie ordering, cosine similarity, explicit caller-supplied minimum similarity, separate consent flags, owner and revision binding, expiration, and a five-result/250-candidate/3072-dimension bound. Missing or stale embeddings cannot contribute semantic scores. Output contains record IDs and ranking signals only; they are not scientific confidence. No text leaves the process. This component does not obtain authorization, generate embeddings, persist vectors, or replace the currently deployed lexical search.

## Reproducible verification

Node 22.16.0, local isolated directory. `node --test tests/eyra-hybrid-memory-ranking.test.mjs`: 7 tests passed, exit 0. `node scripts/benchmark-eyra-hybrid-memory.mjs`: exit 0; 250 synthetic candidates, 128 dimensions, 30 measured repetitions after 5 warmups. Lexical recall@2 0.5, p50 0.239 ms, p95 1.166 ms; hybrid recall@2 1.0, p50 2.068 ms, p95 2.734 ms. Fixture labels and vectors were constructed to exercise the semantic-only path; these numbers are NOT evidence of multilingual model accuracy, production retrieval latency, or superiority on real research. Exact source, tests and benchmark Git blob hashes verified against local `git hash-object`.

## Remaining integration gates

- Separate reviewed semantic-processing consent and server-side authorization before any embedding generation; no external provider enabled.
- Private vector store, owner-scoped access, current revision hashing, expiry/revocation/delete lifecycle, quota/cost budgets and model version registry.
- Integration with the existing lexical memory RPC and #1037; never load vectors or memory for a revoked account. Validate using real Greek/English consented and independently labeled data, and staging account-isolation and deletion tests.
- Full checkout blocked by GitHub DNS in the execution environment; GitHub Actions queued. Status: TESTED (isolated ranker only); end-to-end semantic memory remains IN PROGRESS and production verification BLOCKED. No hosted migration, paid service, merge or deployment authorized by this increment.

## Lifecycle increment

A provider-neutral one-attempt embedding coordinator now computes a SHA-256 revision of the exact versioned text, checks separate consent flags and owner/expiry, binds the model and vector dimensions, rereads consent and content after the provider returns, and requires a matching atomic-write receipt. A server-controlled non-reused consent epoch is required. No implicit retries. The adapter MUST authenticate the owner and perform the final comparison in a single transaction; no production adapter, vector schema, or provider is installed. Revoking consent cannot retract data already sent in an in-flight request. Existing vectors must still be deleted by the future store lifecycle. No external calls were made.

Node 22.16.0: `node --test tests/*.test.mjs` in isolated /tmp/eyra-hybrid-next, exit 0, 16/16 (7 existing ranker + 9 lifecycle tests). New source and test Git blobs match the exact tested bytes. Mock adapters test behavior only, not database atomicity or actual embedding quality. Full checkout DNS still fails (exit 128); PostgreSQL and Supabase CLI are absent locally. Hosted schema, runtime wiring, quota accounting, consent UI and actual multilingual evaluation remain BLOCKED or IN PROGRESS; no product promoted.

## Consent epoch ranking follow-up

Ranking now requires the current, independently verified consent epoch to match both the query embedding and every stored embedding eligible for semantic scoring. A vector from an older consent epoch is unusable, even with identical content and model. This does not physically delete vectors: a transactional store and revocation/deletion lifecycle remain mandatory. Lexical-only behavior is unchanged.

Node 22.16.0, exact five changed code/test/benchmark Git blobs verified locally. `node --test tests/*.test.mjs`: 17/17 pass, exit 0. `node scripts/benchmark-eyra-hybrid-memory.mjs`: exit 0, same synthetic fixture, lexical recall@2 0.5 p50 0.239 ms p95 0.645 ms; hybrid recall@2 1.0 p50 2.255 ms p95 3.787 ms. These are fixture results, not production or actual language-model evidence. No hosted writes, real embeddings or integration claims.

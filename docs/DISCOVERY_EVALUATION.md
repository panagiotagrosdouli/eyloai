# Discovery evaluation protocol

EYLO discovery should be evaluated as an information-retrieval system, not by visual inspection alone.

## Goals

The evaluation should answer four questions:

1. Are the first results actually relevant to the user's research question?
2. Are duplicate or metadata-child records removed reliably?
3. Does the result set preserve useful source diversity without promoting irrelevant records?
4. Does the system degrade transparently when one or more providers fail?

## Benchmark layers

### 1. Deterministic regression benchmark

`npm run benchmark:relevance` uses synthetic relevant records and adversarial distractors. This protects ranking rules, DOI normalization and metadata-noise filtering from regressions.

This benchmark is necessary but not sufficient because synthetic records are easier than live scholarly search.

### 2. Human-judged offline set

Maintain a versioned set of research tasks covering:

- biomedical research,
- computer science,
- climate and sustainability,
- social science,
- interdisciplinary topics,
- beginner and expert intents,
- recent and foundational literature intents.

For every query, independently label a pooled set of candidate records as relevant, partially relevant or not relevant. Keep judgments separate from the ranking code.

Recommended primary metrics:

- Precision@5
- Precision@10 (now emitted by the same frozen-label evaluator; exact denominator 10 even when fewer records are returned)
- nDCG@10
- duplicate rate
- metadata-noise rate
- source diversity at 10
- zero-result rate

Report metrics by domain and user intent, not only as a single aggregate number.

### 3. Live retrieval health and automated anchor diagnostic

`npm run benchmark:relevance:live` queries the configured deployment's `/api/discovery` proxy (production by default, override with `EYLO_LIVE_BASE_URL`). It is an operational health check, not a deterministic CI gate, because upstream indexes can be slow or temporarily unavailable. A proxy error is reported as an error; the check does not silently switch to direct provider requests.

The script also reports **heuristic anchor coverage**, based on literal concept groups. This is not precision, judged relevance, or evidence of scientific quality. It is a coarse diagnostic for obviously off-topic results and must not be used as a substitute for the human-judged set below.

Coalesced subscribers must respect their own cancellation/deadline without releasing the initiating request's provider slot. The initiating request still owns the upstream deadline; a failure of that request can affect all subscribers. The regression fixtures are synthetic and do not establish a measured live latency improvement.

Track:

- provider availability,
- provider latency,
- total retrieval latency,
- partial-result frequency,
- number of unique normalized records,
- source contribution after deduplication.

### 4. Product follow-through

Retrieval quality should also be connected to user actions without treating engagement as scientific relevance. Useful product signals include whether users save a paper, open a source record, create a project from a search or return to a saved search.

These behavioral signals should complement, not replace, human relevance judgments.

## Release criterion

A ranking change should not ship solely because it improves one example. Require:

- no regression in deterministic tests,
- documented results on the human-judged set,
- inspection of the largest wins and losses,
- no material increase in duplicate/noise rate,
- preserved partial-source resilience.

## Scientific interpretation

Citation count, recency and provider relevance scores are ranking signals, not measures of truth or study quality. EYLO should keep source-backed metadata, model inference and uncertainty visually and semantically distinct.


### 2026-12-15 source-error provenance candidate

The frozen December 14 COM-01 run recorded 11,570 ms, four available providers and a Semantic Scholar HTTP 429 with a null error code. The gateway already emits SOURCE_RATE_LIMITED for a provider-side rate limit and INVALID_SOURCE_RESPONSE for malformed successful provider responses, but the client previously discarded these codes. This candidate retains both codes only at their matching HTTP statuses (429 and 502) through paper source status and snapshot capture, and distinguishes invalid responses in the UI. Raw upstream messages are not retained, and quota/coordination policy is unchanged. The historical snapshot is unchanged; the cause of its 429 cannot be established retrospectively from its null code. This is diagnostic fidelity, not a latency or availability improvement. Automated regression coverage is included; full CI, fresh hosted capture and genuine human evaluation remain outstanding. No production changes were made.

New benchmark captures opt into per-source `latency_ms`, measured using a monotonic clock from each source task's start until fulfillment or rejection, including gateway/network/body processing and any source-session wait. These durations overlap because retrieval is parallel; do not sum them or treat them as pure upstream latency. Historical snapshots have no per-source timings and are not rewritten. Normal product requests do not receive this optional field. The quota-stop rule remains unchanged.

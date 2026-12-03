# Public discovery diagnostic — 2026-12-03

This is a live retrieval diagnostic, **not** a human relevance evaluation,
a scientific review, or evidence that a Preview implements a fix.

- Target: [EYLO public deployment](https://eyloai.vercel.app/), with matching
  public release manifest and deployment status at
  `957ed32032bed93f99ea5606e58a4cd24da56986`.
- Report timestamp: `2026-12-03T15:35:00.747Z`. One run of the existing
  `npm run benchmark:relevance:live` over five public English queries.
- Result: exit 1. Four of five queries met minimum source coverage; all four
  cleared the automated anchor threshold (mean anchor coverage 0.90).
  No human relevance labels were collected.

| Query | Records | Indexes responding | Primary indexes in ranked results | Source coverage |
| --- | ---: | ---: | ---: | --- |
| Robotics for independent ageing | 9 | 3 | 1 | FAIL |
| AI for early cancer detection | 10 | 3 | 3 | Met |
| Climate adaptation for coastal cities | 10 | 3 | 3 | Met |
| Trustworthy AI in higher education | 10 | 3 | 3 | Met |
| Uncertainty-aware trajectory prediction of vulnerable road users | 10 | 3 | 2 | Met |

OpenAlex, arXiv and Crossref responded in every case. Semantic Scholar
reported HTTP 429 on all five queries. Europe PMC gave no HTTP status in
three cases and HTTP 429 in two. HTTP 429 is an availability observation, not
evidence that a provider has no relevant records. Do not retry repeatedly or
change thresholds to produce a passing diagnostic.

## Reproduced identity gap

For the road-user query, one work appeared twice: OpenAlex supplied
`10.48550/arXiv.1809.03916`, and arXiv supplied
[the same preprint, version 1](https://arxiv.org/abs/1809.03916v1) without a DOI
field. Canonicalizing this exact arXiv identifier should retain both providers
on one record. Do not use shared title and authors alone to collapse distinct
preprint and journal DOI records, or treat two index entries as independent
scientific evidence.

The result for the ageing query and independent human review remain
unresolved. Re-test on a verified candidate once the source fix is deployed
to an authorized staging environment; keep a single benchmark run within
provider quotas and report the failed case unchanged until verified.

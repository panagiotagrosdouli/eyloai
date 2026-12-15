# Scientific Validation

## Existing protocol

`docs/DISCOVERY_EVALUATION.md` defines deterministic regression, a human-judged offline set, live retrieval health diagnostics, product follow-through, and release criteria. It appropriately says heuristic anchor coverage is not judged relevance and citation count is not study quality.

## Baseline

No frozen human-labeled result set, benchmark output, citation traceability audit, or scientific review was available in this session. Scientific reliability is therefore **unknown**, not passed.

## Validation requirements

- Keep query sets and human judgments versioned separately from ranking code.
- Cover biomedical, computer science, climate, social science, and interdisciplinary queries; beginner and expert intents; recent and foundational intents.
- Report Precision@5, Precision@10, nDCG@10, duplicate/noise rates, source diversity, zero-result rate, provider availability, and latency by query category.
- Inspect largest wins and losses and preserve source provenance for every retrieved record.
- Verify that generated claims distinguish retrieved evidence, model inference, and uncertainty.
- Require domain-appropriate human review for scientific conclusions; do not infer efficacy or truth from citations, engagement, or relevance ranking.
- Record sample size, adjudication method, disagreements, and limitations.

Do not describe EYLO as scientifically validated until these criteria have actual evidence.

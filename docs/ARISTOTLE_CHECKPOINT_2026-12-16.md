# ARISTOTLE scientific engineering checkpoint — 2026-12-16

Status: draft PR #1200, issue #81 open, no production approval. Main at 406df9f3f8697139352dd1add680e38ac2b714da at inspection. Prior PR head f35553a488bead89cb6d8c678263dc34bca23ccf mergeable, CI Quality Gate / Build / Product quality queued (49768096933 / 49768096991 / 49768096746); Vercel free daily deployment limit reached. Do not rerun repeatedly. Native Node 22.16 available, git remote access fails DNS. No native repo tests or fresh hosted capture executed in this session.

## Integration and reproducibility

ATLAS review https://github.com/panagiotagrosdouli/eyloai/pull/1200#pullrequestreview-6368655445 asks for #1044/#1055 compatibility and frozen synthetic pool. Verified identical Git blobs across main, #1200, #1044 head 34d980d and #1055 head 2a99473 for scorer (642c694...), evaluator (fe97484...), review CLI (507a8c5...), independent-review helper (0f351d5...). No change to those four files. V1 (5fd177c...) retains all 50 original prompts and disciplines required by #81; V2 (22e3408...) has 50 unique prompts/IDs, 45 topical and five anchors across requested five fields. V2 is not a replacement for #81's original topical distribution and is not an independent holdout of v1.

Separate anchors-v1: 15 source-checked known items (three per domain), overlaps five v2 records; not an untouched holdout, deliberately mostly well-known papers. No retrieval performance inferred. Capture with EYLO_DISCOVERY_BANK=anchors-v1; do not aggregate with topical relevance. Complete-provider subset Hit@10 and MRR@10 report explicit denominators, exclude degraded and unknown coverage; partial hits visible and partial misses indeterminate. This is conservative diagnostic policy, not a claim that every provider is needed for every field. A full-provider rate may be selection-biased. Report degraded outcomes separately. No metadata accuracy inference from same titles. Source diversity and complete-provider zero-result status included. Metadata-noise rate requires an independent rubric, not a fabricated grade.

Deterministic JS smoke checks executed in connector isolate on fetched source with imports/exports stripped for evaluation, NOT native Node or CI: historical COM-01 availability .8, one repeated title group, zero exact duplicates; synthetic frozen pool P@5=.2, P@10=.1, nDCG@10=.5364180057596336, duplicate credit once; synthetic coverage cases hit, miss, partial miss, outage, partial hit; complete-only MRR and hit rate .5 on two synthetic queries. These are engineering fixtures, NOT real human scores. Regression suite added; exact candidate CI pending.

## Issue #81 acceptance and next tasks

- Query bank: existing v1 meets count/disciplinary structure; representative sampling and independent relevance remain unvalidated.
- Pooled candidates: frozen-pool contracts and reviewer CLI exist; actual comparative pool and human labels absent.
- P@5, P@10, nDCG, duplicate, zero-result, source diversity and domain/intent: implementation exists; no real aggregate results.
- Metadata noise: define blinded annotation category and denominator, separately from relevance; no real measurement.
- Ranking wins/regressions: require paired baseline and held-out judgments; no ranking formula changes.
- Next exact action: inspect CI for the new head, request ARGUS and ATLAS independent review, resolve actual failing checks if present, then capture approved staging runs within quotas. Freeze topical comparator pool and assign independent reviewers; reserve untouched evaluation topics before tuning.
- Subsequent engineering: evidence ledger claim support and non-DOI identity; research gap counterevidence; independent data lab statistical fixtures. Coordinate ownership with PROMETHEUS and Backend via GitHub rather than modifying orchestration. No production writes, quota bypass, new paid services or claim of human review.

Reproduction: node --test tests/discovery-diagnostics.test.mjs; node scripts/discovery-diagnostics.mjs benchmarks/discovery/2026-12-14/COM-01.json. See original audit for existing capture command and review protocol.

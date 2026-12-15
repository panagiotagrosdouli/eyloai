# EYLO Discovery Benchmark v1 — human-judged protocol

## Current status
This repository includes **50 curated research questions**, an annotation template generator, and a deterministic scoring engine. **No human relevance labels or validated Precision@5/nDCG@10 scores have been collected yet.** The existing synthetic ranking regression and live anchor diagnostic are separate, and must not be represented as this benchmark's results.

## Research design
- Five domains, 10 queries each: computer science, biomedicine, climate/sustainability, social sciences, interdisciplinary.
- A range of research intents and novice/researcher levels.
- Freeze the exact queries and retrieval snapshot with the production commit, retrieval date (UTC), settings (level/goal/recency), enabled sources, provider failures, and deployment URL.
- Capture at least the **top 10** EYLO results for each query. Store stable DOI/ID, title, publication year, source index and source URL. Avoid identifying users or storing CV text.
- Ideally pool top results from at least one baseline (e.g. OpenAlex relevance ranking) for stronger comparative scientific claims; maintain a consistent labeling protocol across methods.
- Two independent annotators per query are recommended. Randomize record order for annotation and hide system rankings/source identity where practical. Resolve disagreements by adjudication and report agreement (e.g. weighted Cohen's kappa); do not silently average incompatible labels.
- Relevance rubric: **0 = irrelevant** to the research need; **1 = partially relevant** (related but insufficient focus/method/context); **2 = directly relevant** (answers or materially informs the research question). A paper is not necessarily high-quality because it is relevant.
- Specify ahead of time whether retracted papers, metadata-only notices, inaccessible full text, duplicate versions and non-paper records are excluded or judged.
- Report a domain-level and intent-level breakdown, query counts, missing results and source outages.

## Snapshot schema
Create a JSON file such as `benchmarks/discovery/results-2026-11-07.json`:

```json
{
  "queries": [
    {
      "id": "COM-01",
      "domain": "computer_science",
      "intent": "review",
      "results": [
        {"id": "W123456", "doi": "10.1234/example", "title": "Example source", "source_index": "OpenAlex"}
      ]
    }
  ]
}
```

This is **schema illustration, not real retrieved evidence**. In actual runs use query IDs from `queries.v1.json` and record real search responses and retrieval metadata. The evaluator does not retrieve anything itself.

## Procedure
1. Freeze retrieval snapshots before seeing or changing relevance grades.
2. Run `node scripts/evaluate-discovery.mjs template path/to/results.json path/to/labels.json`. The command refuses to overwrite an existing annotation file.
3. Have independent reviewers inspect the actual paper title/abstract and source page; assign each label a grade `0`, `1`, or `2`, an annotator identifier, and short justification. The template's `null` grade **must be replaced**. Avoid recording personally identifying information in reviewer identifiers.
4. Adjudicate conflicting ratings to one final, versioned label per query/record; keep raw independent ratings separately. Include exactly the frozen candidate records in the final judgment file (see pool protocols below).
5. Run `node scripts/evaluate-discovery.mjs evaluate path/to/results.json path/to/adjudicated-labels.json path/to/report.json`.
6. The report writer refuses to overwrite an existing report, retrieval snapshot or label file. Choose a new output filename. Review results manually and report uncertainty intervals (e.g. query-level bootstrap 95% confidence intervals), per-domain performance, examples of false positives, duplicate records, source downtime, and limitations. Baseline comparisons should use paired query-level tests.

## Metrics and safeguards
- **Precision@5** uses binary relevant = grade 2. The denominator is 5 even when fewer results appear.
- **nDCG@10** uses graded gain `2^grade - 1` and logarithmic discount; ideal ranking is computed from all assessed pooled items.
- Duplicate records occupy ranks but get no second relevance credit.
- Other output: top-10 duplicate rate, source diversity, and zero-result rate.
- Unjudged top-ranked records cause an explicit error; **unjudged is never treated as irrelevant**. Empty response is treated as empty retrieval, not evidence of irrelevance.
- A low score may arise from upstream source outages, topic ambiguity or weak ranking; analyze failures separately.
- Do not select a ranking change based on the same benchmark it is scored on: use a development set and an untouched holdout test set.
- This framework does **not** prove correctness of papers, evidence synthesis, EYRA citations, or research-gap proposals.

## Publication readiness
Publishing a scientific comparison requires real independent annotations, a frozen baseline and retrieval configuration, detailed error analysis, appropriate uncertainty estimates, provenance, and a replicable artifact. Until then label all outputs as engineering diagnostics, not peer-reviewed scientific findings.

## Capture and replay

Set `EYLO_LIVE_BASE_URL` to an approved gateway origin. Run `node scripts/capture-discovery.mjs snapshot.json COM-01 COM-02` with explicit bank IDs. Each query uses the application ranking pipeline and requests up to five providers. The command stops on HTTP 429 or total unavailability, writes diagnostics to a new file and exits nonzero. Inspect the provider status before interpreting coverage. A partial query set cannot be scored. A completed query with partial provider availability may be analyzed with that limitation disclosed.

Generate a fresh template for each snapshot. Keep the SHA-256 field through adjudication. It hashes the parsed snapshot serialized with JSON.stringify, including order and settings. This binds the inputs but cannot authenticate reviewers. For legacy labels, regenerate and manually reconcile before scoring. Reported latencies include retrieval and local ranking. Percentiles use nearest rank, missing measurements are excluded, and provider availability is the mean fraction of enabled providers returning successfully per measured query. Source diversity counts distinct primary labels in the top ten.

The 2026-12-14 COM-01 pilot uses the candidate client with the public gateway. A separate identity probe observed deployment bf0698555f1391cd73729952004a9abbd25fe45f, different from the source baseline. Four providers responded successfully and Semantic Scholar returned HTTP 429. The fixture has ten unjudged records. No human relevance score or release decision follows from this sample.

## Independent reviewer workflow

For a frozen snapshot, create separate pseudonymous review packets:

```sh
node scripts/discovery-review.mjs template snapshot.json reviewer-a a.json
node scripts/discovery-review.mjs template snapshot.json reviewer-b b.json
node scripts/discovery-review.mjs compare snapshot.json a.json b.json agreement.json
```

The packet order is deterministically shuffled by snapshot and reviewer identifier. It omits original rank and source-index fields; source URLs can still reveal identity. Two real reviewers must independently fill all grades and short notes. Comparison records the confusion matrix, exact agreement and quadratic-weighted Cohen's kappa (null for a degenerate denominator). It does not average disagreements.

Create an adjudication JSON with `snapshot_sha256` and `review_sha256` copied from agreement.json, a distinct pseudonymous `adjudicator`, and `judgments` containing only disputed records with `query_id`, `record_id`, integer `grade` and nonempty `note`. For no disagreements use an empty array. Then:

```sh
node scripts/discovery-review.mjs finalize snapshot.json a.json b.json adjudication.json final.json
node scripts/evaluate-discovery.mjs evaluate snapshot.json final.json report.json
```

The final file is compatible with the existing scorer. The scorer also checks the frozen query/title/year/URL fields and a nonempty justification; do not edit metadata when grading. Retain the raw review and adjudication files privately. Hashes bind the inputs, but cannot prove human independence or reviewer identity. This workflow covers either deduplicated top-ten records or an explicitly frozen comparative candidate pool. Automatic construction of a multi-system pool, paired analysis and actual reviewer recruitment remain separate work. No human grades have been collected by this implementation.

## Query-level uncertainty

The evaluation command includes seeded 95% percentile bootstrap intervals for mean Precision@5, Precision@10, nDCG@10 and duplicate rate. The default is 2,000 replicates, sampling entire queries with replacement (not individual papers). The seed and sample size are recorded. With a single query, intervals are null. These descriptive intervals are conditional on the judged pool and do not account for reviewer uncertainty, representativeness or multiple comparisons. No human relevance labels are generated.

## Explicit judgment-pool protocols

Default snapshots score only unique retrieved top-10 records. For comparative evaluation, put a **unique** array of canonical candidate records in each query's `candidate_pool` before freezing and hashing the snapshot. Include all retrieved top-10 identities plus independently selected comparator records. Use the same frozen union for each compared system. Both template generators review the entire declared pool; the scorer rejects missing and foreign labels, duplicate pool identities, and retrieved records missing from the pool. nDCG's ideal ranking uses all grades in that declared pool; duplicate retrieved positions still earn zero additional gain. Do not mix protocols within an aggregate report or compare their nDCG values as if they shared a denominator. The current CLI scores one snapshot at a time; it does not automatically pool systems or calculate paired significance. Reports identify the protocol and include query-bootstrap intervals in both JSON and console output. No human grades are inferred.

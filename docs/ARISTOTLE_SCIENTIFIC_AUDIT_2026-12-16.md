# ARISTOTLE scientific audit — 2026-12-16

Status: source-level audit and candidate benchmark instrumentation. NOT independently scientifically validated; no production change or release approval.

## Evidence and scope

Selected panagiotagrosdouli/eyloai because its main tree contains the current six research workflows and existing December evaluation work. Other similarly named repositories were inspected only for paths. Source references are relative to this repository. Historical capture is benchmarks/discovery/2026-12-14/COM-01.json; its gateway identity differed from its client source baseline (see benchmark README). No new live capture or human judgment was performed in this audit.

| Component | Existing safeguards observed in source | Remaining validation |
|---|---|---|
| Discover | scholarly-record-identity.mjs, scholarly-resilience.mjs, version flags, source status, human evaluation pipeline | Known-item recall, pooled relevance, repeat live recovery, version-aware study grouping |
| Literature Review | literature-review-methods-audit.mjs validates documented criteria, calendar date, screening and exclusion reasons | Independent dual screening and extraction, full-text claim support, search completeness; PRISMA/PRISMA-S reporting is not certification |
| Research Gap Finder | research-gap-candidates.mjs maps proposals to real retrieved IDs and optional counterevidence; research-gap-coverage.mjs reports sources | Independent novelty assessment, disconfirming literature, explicit limits; no proof of absence from search |
| Citation Verification | citation-verification.mjs checks DOI/title/year/first surname; records Crossref integrity notices | Full author and bibliographic accuracy, non-DOI records, correction/retraction coverage and separate claim support |
| Knowledge Graph | research-knowledge-graph.mjs rejects ambiguous saved identities, requires recorded OpenAlex IDs and evidence-specific edges | Real edge precision, author disambiguation, completeness under truncation |
| Research Data Lab | research-data-provenance.mjs fingerprints exact bytes; recent random-effects and power reference tests documented | Independently reproduce numeric fixtures, check missing data, assumptions, effect sizes, uncertainty and export reproducibility; file identity is not validity |

References for reporting: PRISMA 2020 https://doi.org/10.1136/bmj.n71 and PRISMA-S https://doi.org/10.1186/s13643-020-01542-z.

## Measured historical engineering diagnostic

COM-01: 10 returned records, 11,570 ms, 4/5 providers available (80%). Raw provider counts OpenAlex 20, arXiv 8, Europe PMC 20, Crossref 20, Semantic Scholar 0 (HTTP 429); 68 upstream rows before any deduplication, not 68 unique publications. Four primary provider labels in top ten. Ten distinct benchmark record identities, one repeated-title group containing two distinct IDs (ranks 1 and 2). The historical snapshot has no version flags or author/type evidence. The two SuperVINS records are independently identifiable from https://arxiv.org/abs/2407.21348 and https://ieeexplore.ieee.org/document/10949688/ (DOI 10.1109/JSEN.2025.3556257). Treat them as possible related versions, not automatically interchangeable or independent studies. The existing identity module deliberately flags possible versions without merging. Do not retroactively label the historical capture or claim a current production defect from it.

Precision@5, nDCG@10, overall citation correctness and recovery success after cooldown: NOT MEASURED. Partial-result survival observed once; time-to-recovery not observed. Historical capture is one query, not representative of the five fields.

## Candidate changes

- queries.v2.json: 50 purposively selected prompts, 10 each in medicine, engineering, computer science, natural sciences and social sciences; 45 topical and five known-item queries. Reuses nine existing questions in each of medicine, computer science and social sciences, so v2 is not an independent holdout of v1. New anchors checked on source pages on 2026-12-16. Known-item rank measures exact ID retrieval, not general relevance. Keep anchors separate from topical relevance aggregates.
- Capture selects v1 by default and v2 with EYLO_DISCOVERY_BANK=v2. Preserves reported authors, type, metadata conflict and explicit possible-version flag (false means not flagged, not proof of unrelatedness). Historical files and v1 remain untouched.
- Operational diagnostics distinguish exact record duplicates, same-title distinct-identity groups, missing legacy flags, availability, rate-limit incidents, latency and known-item rank. No automatic human labels or change to ranking, application deduplication, or citation identity.
- Regression tests cover the historical snapshot, synthetic edge cases and bank composition. Test definitions are added, but execution/CI not verified in this audit.

## Reproduction

Use an isolated approved gateway; record its exact deployment SHA separately from the client SHA, date, limits and settings. Do not bypass quotas; capture stops on 429 or full outage. Use a fresh destination every run.

    node --test tests/discovery-diagnostics.test.mjs
    node scripts/discovery-diagnostics.mjs benchmarks/discovery/2026-12-14/COM-01.json
    EYLO_DISCOVERY_BANK=v2 EYLO_LIVE_BASE_URL=https://approved-staging-origin.example node scripts/capture-discovery.mjs snapshot-new.json MED-A1 ENG-A1 COM-A1 NAT-A1 SOC-A1
    node scripts/discovery-diagnostics.mjs snapshot-new.json

Replace the example gateway with an actual approved staging origin. Run topical queries separately; freeze the union of EYLO and comparator top ten candidates, sample further if feasible, and independently label 0/1/2 with two domain reviewers and a third adjudicator. Existing discovery-review.mjs and evaluate-discovery.mjs are the review and scoring commands. Preserve raw grades, evidence locators, agreement and paired query-bootstrap uncertainty. Preregister development vs untouched test IDs and comparator settings before changes. A five-domain purposive bank is not a statistical sample of all research fields.

## Proposed acceptance protocol (not achieved targets)

Report P@5, nDCG@10, known-item hit@10 and reciprocal rank, per-domain results, exact and manually adjudicated study-version duplicates, provider availability and marginal unique coverage, field-level citation accuracy and claim-level support, latency distribution and recovery success. Use eligible denominators and missing-data counts. Never estimate true recall from a top-ten pool; report pooled recall only. Test 429 with Retry-After, timeout, malformed response, 5xx, cold/warm cache, total outage and restoration in disposable fixtures. Record degraded-state visibility and time to first successful post-failure request. For citation checks use real DOI and non-DOI records and controlled metadata mutations explicitly marked synthetic; no fake citations presented as real. For graph checks sample edges against original records. For Data Lab cross-check reference outputs against versioned SciPy/R/statsmodels, with declared tolerances.

Release gate: no fabricated source identities; no unsupported claim presented as verified; all tested degraded states visible; numeric reference fixtures pass; report independent judgments with denominators and uncertainty. Quantitative quality thresholds must be approved before grading. No production merge, deployment, migration, billing change, or live user data mutation is requested. Full scientific definition of done remains unmet.

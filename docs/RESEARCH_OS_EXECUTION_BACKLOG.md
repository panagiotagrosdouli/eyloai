# EYLO research operating system — execution backlog

Scope requested 2026-12-15. Extend existing product surfaces before creating parallel tools. Baseline 2c1b0ebfb81fe6faa56bc85e26c2ad5cfda3060c. Status: candidate, not release approval. Existing master roadmap, 77-product verification and launch gate remain authoritative.

| Workstream | Scope and acceptance gate | Status |
| --- | --- | --- |
| Scientific synthesis | Systematic review: register protocols, search provenance, deduplication, independent title/abstract and full-text screening, reconciliation, extraction, flow counts and exports; compare with real reviewer records. Meta-analysis: effect measures, forest plots, heterogeneity, sensitivity, justified small-study-effect diagnostics, validated reference calculations. | Existing partial; candidate adds exclusion-reason counts and leave-one-out sensitivity. |
| Statistics / Compute | Extend Data Lab, validate against independent R/Python references, analysis assumptions and missingness; isolate arbitrary Python/R execution with no default network, secrets or cross-account access, quotas and cancellation. | Pending |
| ELN / reproducibility | Versioned protocols, immutable audit events, experiment/data links and hashes, environment and analysis manifests, controlled corrections and reproducible export. | Pending |
| Figures / writing / publishing | Accessible editable figures and unit checks; citation-linked claims, BibTeX/LaTeX, versioned manuscripts, journal templates and publication tracker; never imply submission without provider receipt. | Pending |
| Peer review | Role-bound blind review, pinned manuscript versions, inline notes, consent and multiple rounds with cross-account tests. | Pending |
| Funding / proposals | Official European and global sources with dated provenance and terms; improve existing research/grant proposal builders with independent scientific review and export verification. | Pending |
| EYRA | Consent-based semantic memory and deletion; bounded durable research agents with approval/cancellation/receipts; claim-to-source support checks with uncertainty; typed knowledge graph edges; proactive alerts with quotas and opt-out. | Pending |
| Integrations / datasets / patents | Zotero, GitHub, Drive and ORCID with scoped OAuth/revocation; dataset and patent indexes with attribution, terms, provenance and coverage limitations. | Pending |
| Mobile / browser / marketplace | Validate responsive existing workspace first; native iOS/Android, browser capture with consent and limited permissions; template/workflow marketplace with moderation, permissions and safe import. | Pending |
| Commercial readiness | Reconcile hosted DB only after backup, isolated staging and owner-approved migration plan; two-account RLS, CI exact-head, provider reliability, Stripe test mode, GDPR/counsel, real research pilots. | Blocked / NO-GO per existing release gate |
 
## Candidate boundaries

- No new production services, billing activation, migrations or paid infrastructure requested.
- No claims of PRISMA compliance, scientific correctness, publication bias detection or production completeness from these changes.
- Leave-one-study-out refits the existing model, requires explicit confirmation, respects minimum-cell settings, caps work at 100 studies and returns only a range and largest absolute shift. Aggregates are not guaranteed anonymous; the optional sensitivity result is not exported.
- Exclusion-reason counts are based solely on recorded title/abstract decisions, group exact trimmed text and suppress misleading totals if log entries are malformed or duplicated.
- Full browser, exact-head CI, independent statistical reference and researcher acceptance remain required before release.

## Dependency order

1. Recover CI and establish an authorized isolated staging target; validate DB contract, restore, RLS and real user journeys.
2. Finish evidence provenance, screening, statistical validation and proposal integrity on existing surfaces.
3. Strengthen EYRA durable orchestration and scoped memory, then connect projects, files, evidence and approvals.
4. Add new external providers, sandbox compute and integrations only after threat-model and cost/consent review.
5. Pilot usability, scientific workflows and payment lifecycle; then consider wider deployment and new product families.

References: [master roadmap](EYLO_MASTER_ROADMAP.md), [14–15 December verification](integration/verification-20261214.md), [launch gate](LAUNCH_READINESS_GATE.md).

## Candidate batch 2

- Added opt-in local descriptive funnel plot for 10–100 independent estimates on a common scale, with numeric table, selected-model reference and explicit limitations. No formal publication-bias test or adjustment; no individual values in exports.
- Added checklist-derived reproducibility follow-ups on the existing project surface; no schema or persistence contract change, no reproducibility certification.
- Added an evidence-review count for candidates without accepted excerpts, separate from conflicting and retained candidates, and rejected malformed/credential-bearing/non-HTTPS evidence links. This is still model assessment of abstracts, not independent full-text fact checking.
- Existing BibTeX/RIS export, forest plots, Data Lab regression and proposal builders were found in source and were not duplicated. Hosted acceptance remains open.

## Candidate batch 3

- Added extraction coverage in Evidence Matrix Studio: loaded versus selected sources, recorded abstracts, human note counts and explicitly unavailable AI draft fields. Duplicate selected source records are excluded from coverage. This is not a full-text extraction or quality certification.
- Existing funding API already contains EU Funding & Tenders and Grants.gov integration. Tightened EU topic identity, official links and duplicate-record handling; dropped or ambiguous records trigger partial retrieval, and an entirely invalid provider response is not a successful empty search. Live provider acceptance remains outstanding.
- Added regression cases and explicit type documentation for optional meta-analysis settings. No new provider keys or infrastructure were provisioned.

## Candidate batch 4

- Proposal QC now rejects ambiguous duplicate source IDs and malformed reference lists, counts claims without resolved citations, and explicitly reports when the bounded contradiction screen is incomplete. This is structural review, not semantic scientific validation.
- EYRA's existing explicit owner-scoped memory manager now has local accent-insensitive content/category/expiry filtering of its latest 50 verified records. No query leaves the device; this is not semantic retrieval, and no new memory is captured or enabled. Full semantic recall, pagination and hosted acceptance remain pending.

## Candidate batch 5

- Data Lab now compares a current local CSV fingerprint and file size to the loaded private catalog records. File identity is not data correctness or independent reproduction.
- Added first-page public dataset DOI metadata discovery through DataCite's documented public REST endpoint (https://support.datacite.org/docs/api-queries). Explicit search only, credentials omitted, no local data sent, no automatic downloading or license claims. Browser cross-origin access and live provider acceptance still require validation. Invalid or duplicate records are suppressed and partial coverage labeled.
- Added a UTC-calendar deadline overview for existing journal, experiment and publication records. Dates are user-supplied; no notifications, external submission, or publisher integration were added.

## Candidate batch 6

- Added development-preview Chromium extension at extensions/eylo-browser, with temporary activeTab permission, local reference JSON and explicit public EYLO search. It does not import into the authenticated Library, store browsing history or run background capture. Browser installation, manual security/privacy checks and store review remain outstanding.

## Targeted native test checkpoint

At commit bbd7c5f210e647b6871aa5ac562f793693d46ea9, reconstructed four exact Git blobs for dataset discovery and browser capture source/tests and verified them with git hash-object (8a100332268c2794c0f968906f74befb75b73cc4, 830c0c773adaf2cfc710169f00a3b6d402bc42c6, 5cc18d1f90ff75a90ac690e0cc3da03910ddd4ec, 21ad069d6021c0c2ea8c1ef3ff676d06985ec04e). Native Node v22.16.0: 7 passed, 0 failed. These are reruns of targeted cases, not additional distinct tests. No real DataCite request, extension installation or full build was executed. Full Git checkout still failed because github.com could not be resolved. Added dedicated EU-provider and extension manifest regression tests; these new test files are pending native CI execution. Release remains NO-GO.

## Candidate batch 7

- Added Jupyter notebook export to Data Lab: an unexecuted local Python 3 starter with exact SHA-256/size checks, CSV dimension checks and user-selected descriptive statistics. No raw data, original filename, column names or execution output is embedded. Explicit fingerprint disclosure required. This is not a cloud Python/R runtime or exact replication of EYLO analysis.
- Added local RIS preview in Library for Zotero and other compatible managers. Bounded to 256 KiB and 100 records, with duplicate DOI warnings, no imported link trust or automatic save. Users explicitly open public scholarly search to locate records. OAuth connectors and actual reference synchronization remain pending.

## Candidate batch 8 — after PR #1039 merge

- Six additional built-in project templates (meta-analysis, computational research, qualitative research, replication, scoping review and data management). These extend the existing six, and only prefill editable planning text. No marketplace publishing, execution or approval.
- Added portable JSON of the currently drawn knowledge graph topology, with fresh export-only node IDs, no titles, original identifiers, URLs or content, explicit inferred edge classification and a privacy warning. Topology is not anonymous, and the canvas/loaded-collection limits remain. No server or new external service is involved.

## Candidate batch 9

- Added a local prior-art search log in the project overview alongside Startup Builder, with fixed links to EPO Espacenet, WIPO PATENTSCOPE and USPTO Patent Public Search, official entry pages checked 2026-12-15. User manually records the actual query, date, optional publication number and limitations and explicitly exports JSON. No automatic public search, data transfer, patent result retrieval, project persistence or legal conclusions. USPTO access may require registration. Integrated patent-provider APIs, licensing and hosted acceptance remain pending.

## Candidate batch 10

- Added a base-relative web app manifest, a square vector icon derived from the existing EYLO brand mark, and device installation guidance in Settings. No automatic registration of the offline worker, permission prompts or cache behavior changes. This is a web installation candidate, not native iOS/Android, an App Store release, or evidence of browser installability. Raster fallback and real Chrome/Safari device installation/launch tests remain pending.

## Candidate batch 11

- Manual watchlist retrieval now consumes scholarly source availability and funding partial coverage rather than treating provider failures as empty results. Strict author/institution requests, owner-bound funding lookup, serialized checks within a batch, and separate latest attempt status versus last successful time. Funding partial coverage is a warning, not an exact failed-provider count. Scheduled execution and cross-tab concurrency still need hosted testing; no new scheduling service added.
- EYRA run ledger now groups recorded action receipts into succeeded, failed and unresolved, suppresses ambiguous counts, and warns against automatic replay. No new autonomous permissions or backend mutations were added.

## Candidate batch 12 — platform-wide engineering visibility

- Master development roadmap now separates recorded implementation stage from release blockers, shows historical inventory counts, flags missing IDs, rejects ambiguous/malformed inventory rows, and filters blocked products. The word incomplete cannot be mistaken for complete. The 77-product inventory and hosted acceptance gate remain unchanged; no live CI or production readiness is inferred.

- Full-platform release compatibility validator now refuses owner-review readiness when a product is marked COMPLETE but still has recorded blockers or malformed explicit blocker metadata. Added synthetic regression tests. This is a conservative evidence gate, not a new acceptance result.

## Candidate batch 13 — daily organization and learning

- Shared, read-only deadline workload summary for Life and Study Planner, with strict calendar date validation, overdue/today/next-seven-days/later/undated buckets, invalid date warning, duplicate-record rejection and local calendar reference. Counts cover only loaded saved records; no notification or task is created. Corrected the Study Planner label from upcoming exams to open exams and separately counted dated upcoming exams.
- Flashcard scheduled workload forecast distinguishes unscheduled cards from overdue and future review dates; not a mastery prediction. No change to scheduling algorithm or persistence.
- Meeting list uses the same strict ISO parser as its upcoming preview, avoiding permissive date parsing inconsistencies. No changes to meeting permissions or calling services. Native/browser acceptance pending.

## Candidate batch 14 — CI regression repair

GitHub exact-head `68628f89912b99605714374262703f2404edd40c`: Build passed; Product quality (run 49535955185) and EYLO Quality Gate (run 49535955113) failed with five tests. The discovery duplicate fixture supplied an out-of-pool judgment; the approval integration fixture omitted the fingerprint/status in the run insert representation and tool name/argument fingerprint in the action insert representation, contrary to the hardened ledger contract. Updated the test fixtures, not the production metric or approval validators. Added three negative regressions for extra judgments, missing run fingerprints and mismatched action fingerprints. Full native CI must confirm the fix; no safety guard or release gate bypassed.

## Candidate batch 15 — after PR #1048 merge

PR #1048 passed all three GitHub workflows on head f14bd5fbbfde37fc20c6fdb26a0e8c46b7761056 (2523/2523 core tests) and was merged into main at 38ac68a0db2b2fed6655fc5ebb6d5177802e34f4. New work is reviewed separately; push workflows and hosted release acceptance remain distinct.

- Shared private goal milestone overview for Life Goals and Careers. Aggregates active-goal deadlines, incomplete and completed milestones, missing dates and invalid records using the local calendar day. Paused and completed goals are excluded from deadline counts. Strict owner and identity checks, no writes, reminders or new data transmission. Counts are limited to loaded saved records; no independent outcome verification.

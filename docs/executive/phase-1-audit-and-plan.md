# Phase 1: executive audit and plan

Date: 29 December 2026. Scope: first pass of Phase 1 of the master directive. It reuses the existing
[77-product status table](../release/product-status-20261229.md), [release report](../release/release-report-20261229.md)
and `eylo-product-readiness-matrix.json` instead of duplicating them.

## Verdict

Release status remains **NO-GO**. The readiness matrix records 77 products source-mapped, 0 accepted, 77 not run
for hosted acceptance. Three external blockers: hosted staging credentials and evidence, real provider access,
deployment authorization.

## Where the repository stands against the directive

| Requirement | Observed in the repository | Status |
|---|---|---|
| Approved white landing page | Production `main` shows a navy hero; PR #1698 restores the white two-column page with the glacier-blue full stop | Waiting for merge |
| Search-first private home | PR #1699 | Waiting for merge |
| Guest research search | `/search` is a public route | Present; live providers not verified |
| 16 interface languages | 12 catalog locales, mostly about 28 shell strings; Hindi, Bengali, Ukrainian, Kiswahili missing | Partial |
| Localized landing page | `landing-copy.mjs` contains Greek only | Partial |
| Multilingual scientific search | No query translation step found in this pass | Not verified |
| Paper reading with translation, side by side | No paper-reading route found | Not implemented |
| Translation integrity | `translation-references.mjs` checks that citations, DOIs and URLs survive | Partial building block |
| Cross-account isolation | Local and mocked tests | Hosted proof missing |
| Accessibility WCAG 2.2 AA | Automated checks only | No assistive-technology testing |

## Competitors (web sources, checked 29 December 2026)

Only what a source supported is listed. Vendor claims are not independently tested.

| Product | Relevant capability | Source |
|---|---|---|
| Elicit | PRISMA 2020 systematic review workflow, API, research agent (vendor claims) | https://orion.elicit.com/blog/tag/features , https://elicit.com/blog |
| Consensus | Search over 200M+ papers with synthesis; a third-party review reports search in 100+ languages | https://consensus.app/home/blog/consensus-for-university-libraries/ , https://aimojo.io/tools/consensus/ |
| Google Scholar | Scholar Labs AI search and Quick Read | https://scholar.googleblog.com/ |
| Semantic Scholar | Augmented Semantic Reader; Ask This Paper tested on English only | https://semanticscholar.org/product |
| Scite | Supporting / contrasting / mentioning citation classification | https://scite.ai/pricing.md |
| ResearchRabbit, Litmaps | Citation-graph discovery; Litmaps acquired ResearchRabbit in 2025 | https://theaiagentindex.com/agents/researchrabbit |
| Zotero | Free reference manager with a mature citation workflow | https://www.zotero.org/blog/zotero-8/ |
| Gemini Notebook (NotebookLM) | Voice conversation with sources in nearly 100 languages; study outputs | https://www.androidauthority.com/gemini-notebook-new-features-september-2026-3711726/ |

Not yet researched: ResearchGate, Academia.edu, Connected Papers, Mendeley, EndNote, SciSpace (pricing pages only),
Scholarcy, ChatGPT, Perplexity, Claude, Grammarly, Overleaf, Notion, Wolfram Alpha, JASP, jamovi, learning,
teaching and institutional platforms. Pricing, privacy and accessibility columns are still open.

## Positioning

Inference from the table above: multilingual search alone does not set EYLO apart, and matching Elicit, Scite or
Zotero feature for feature is not realistic now. The candidate gap is one path for a non-English reader: ask in
your language, see original sources, read a clearly labelled translation, keep it in a project with provenance.
This is a hypothesis to test with users, not a claim of superiority.

## Next steps, in order

1. Merge #1698 (landing) and #1699 (home) after review.
2. Guest language access: add the four missing locales, translate the landing, search, results and sign-in
   screens in full for Greek first, persist the choice. Other languages are advertised only after review.
3. Multilingual search: translate the query transparently, show the translated query, let the user edit it.
   Needs an approved AI or translation provider.
4. Paper view: original abstract beside a labelled machine translation; DOI and numbers checked for preservation.
5. Hosted acceptance on a disposable Supabase staging project with two test accounts.
6. Product-by-product completion, starting with search, library, projects and documents.

## Needed from the owner

- A staging Supabase project and its keys (not production).
- A decision on which AI or translation provider may receive user queries and abstracts, and its budget.
- Explicit approval before any production deployment or live billing.

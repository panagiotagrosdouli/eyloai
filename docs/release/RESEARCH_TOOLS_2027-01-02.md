# Research tools: what exists, how it was tested, what is missing

Written 2 January 2027. "Tested" means an automated test in this repository that passed on that date with synthetic data. No production data or secrets were used.

| Area | What a person can do | Evidence | Not proven or missing |
| --- | --- | --- | --- |
| Papers | Search several providers, see connected papers as a list or a citation map, filter, tag | `tests/connected-papers.test.mjs`, `tests/citation-map.test.mjs`, `tests/e2e-library-context.mjs` | Live provider answers; Library folders |
| Ask your PDFs (`/pdf`) | Ask questions of whole PDFs; each quote is checked against the page text; OCR runs on the device | `tests/pdf-evidence.test.mjs`, `tests/e2e-pdf-reader.mjs` | Quality of live EYRA answers |
| Does the evidence agree? (`/evidence-check`) | Sort chosen papers by whether they support or contradict a claim, with checked quotes | `tests/evidence-stance.test.mjs`, `tests/e2e-evidence-stance.mjs` | Reads the papers given to it, not the whole literature |
| Writing | In-text citations, bibliography, 8 styles, Crossref check, Word, Markdown, LaTeX with BibTeX, print to PDF | `tests/paper-citations.test.mjs`, `tests/manuscript-export.test.mjs`, `tests/e2e-paper-writing.mjs` | Thousands of journal styles |
| References | Import RIS, BibTeX and CSL JSON (Zotero exports these) | `tests/reference-records.test.mjs`, `tests/e2e-reference-import.mjs` | Direct sync with a Zotero account |
| Shared documents (`/shared`) | Share with connections by role, comment, keep versions, merge simultaneous edits | `tests/integration/shared-documents-postgres.sql`, `tests/e2e-shared-documents.mjs`, `npm run db:two-accounts` | The migration is not applied to the hosted database, so the page says the feature is off. No live cursors |
| Billing | Purchase, upgrade, failed payment, cancel, late and duplicate events | `npm run db:two-accounts`, billing unit tests | Refund events are not handled. No run against real Stripe test mode |
| Languages | Greek and English in the tools above and in navigation | `tests/interface-locale.test.mjs` | Many older pages are English only |

## Before launch

1. Apply `supabase/migrations/20270102120000_shared_documents.sql`, on staging first.
2. Repeat the two-account checks on a hosted staging project.
3. Run checkout, renewal, failure, cancel and refund in Stripe test mode.
4. Set `EYLO_BILLING_LIVE_ENABLED=1` only after step 3 passes. It also turns on plan limits.
5. Look at the next EYRA refusal with status 400. The log now gives the provider's code and field.
6. Turn on leaked-password protection in Supabase Auth.
7. Have a professional check the terms, refund policy and VAT.

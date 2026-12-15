# Competitive audit increment — EYLO Memory

**Audit date:** 2026-12-06 (Europe/Athens)  
**Coverage:** Product 5 of 77. This is one bounded capability review, not a complete competitive audit or product acceptance.

## Verified competitor capability

The official [OpenAI Memory FAQ](https://help.openai.com/en/articles/8590148-memory-faq) documents controls that let users review, edit and delete saved memories and enable or disable memory. It also explains that users can ask what ChatGPT remembers. This audit used the official help page, not third-party descriptions.

## EYLO comparison and implementation

EYLO long-term memory is opt-in and user-authored. The manager supports review, edit, deletion and disabling retrieval; entries are labeled as user assertions and expire after 90 days. `memory.search` returns consent-gated, owner-authenticated entries with `user_asserted_not_verified_scientific_evidence` provenance.

This increment adds a transcript receipt when `memory.search` is used. It reports whether any saved entries matched and their count, states that they are user assertions rather than evidence, and links to the memory manager. It never echoes memory content in that receipt. The receipt rejects malformed or unexpected result envelopes rather than treating them as verified.

## Verification and remaining work

- Focused receipt tests cover a valid result, an empty result, malformed results, and non-echo of private content.
- The full local `npm run check` passed on the candidate.
- Hosted authenticated acceptance, live RLS, account-switch behavior for memory search and the other 76 product competitor reviews remain open. No product status or manual roadmap checkbox is promoted by this audit.

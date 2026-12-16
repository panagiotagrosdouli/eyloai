# EYRA evidence fanout integrity

Base main `2c1b0ebfb81fe6faa56bc85e26c2ad5cfda3060c`. The existing retrieval service now delegates its provider fanout to a tested helper. Independent provider calls are invoked inside promises so an immediate adapter exception does not abort other providers. Malformed record arrays/envelopes count as failed retrieval rather than empty success; genuine empty arrays remain valid. No changes to intent classification, query construction, provider limits, scientific ranking, or downstream evidence validation. Raw provider errors are not returned. Abort still suppresses the evidence packet.

Node 22.16.0: `node --test tests/*.test.mjs` in isolated /tmp/eyra-fanout-next, exit 0, 6/6 new helper tests passed, exact source and test Git blobs verified. The wrapper was authored and hash-checked but not executed with the full repository planner or browser. No real provider requests or costs. Full npm check and actual adapter/browser acceptance remain unverified due checkout DNS failure. Status IMPLEMENTED, helper TESTED. Not a claim-level scientific verification implementation.

## CI follow-up

Product quality run 49527943969 on the previous head reported 2464/2470 tests passing. Five baseline failures are addressed by separate #1044/#1045. The remaining test asserted provider calls existed inside the wrapper rather than the extracted fanout. It now checks the delegation and the actual fanout module, preserving all provider limits, signal forwarding, evidence builder and UI response guards. Full CI rerun required.

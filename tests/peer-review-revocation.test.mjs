import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("peer review identifies a revoked reviewer relationship and offers owner-controlled withdrawal", () => {
  const page = readFileSync(new URL("../src/pages/CollaborationTools.jsx", import.meta.url), "utf8");
  assert.match(page, /!accepted\.includes\(row\.reviewer_id\)/);
  assert.match(page, /shared snapshot remains accessible until you withdraw it/);
  assert.match(page, /Withdraw to revoke reviewer access/);
  assert.match(page, /remove\("eylo_peer_submissions", row\)/);
  const e2e = readFileSync(new URL("../tests/e2e-products.mjs", import.meta.url), "utf8");
  assert.match(e2e, /Withdraw to revoke reviewer access/);
});

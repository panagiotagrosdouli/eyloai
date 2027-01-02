import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("EYLO Universal Search exposes a branded keyboard-first surface", () => {
  const page = readFileSync(new URL("../src/pages/UniversalSearch.jsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(page, /<main className="eylo-page premium-universal-search-page max-w-5xl"/);
  assert.match(page, /aria-labelledby="universal-search-title"/);
  assert.match(page, /id="universal-search-title"/);
  assert.match(page, /id="universal-search-input" aria-label="Search your records"/);
  assert.match(styles, /\.premium-universal-search-page :is\(button, a, input, select\):focus-visible/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
});

test("EYLO Universal Search keeps owner scope, bounded queries and partial recovery explicit", () => {
  const page = readFileSync(new URL("../src/pages/UniversalSearch.jsx", import.meta.url), "utf8");
  const hook = readFileSync(new URL("../src/hooks/useUniversalSearch.js", import.meta.url), "utf8");
  assert.match(hook, /searchWorkspaceSource\(\{\s*ownerId, source/);
  assert.match(hook, /pageSize: UNIVERSAL_SEARCH_PAGE_SIZE/);
  assert.match(page, /Partial results:/);
  assert.match(page, /onClick=\{retry\}/);
  assert.match(page, /maxLength=\{200\}/);
});

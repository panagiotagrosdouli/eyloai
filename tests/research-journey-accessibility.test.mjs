import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("EYLO Research Journey exposes a branded keyboard-first surface", () => {
  const page = readFileSync(new URL("../src/pages/ResearchJourney.jsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(page, /aria-labelledby="research-journey-title"/);
  assert.match(page, /id="research-journey-title"/);
  assert.match(styles, /\.premium-research-journey :is\(button, a, input, select, textarea\):focus-visible/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
});

test("EYLO Research Journey keeps private scope and evidence caveats visible", () => {
  const page = readFileSync(new URL("../src/pages/ResearchJourney.jsx", import.meta.url), "utf8");
  assert.match(page, /ownerId/);
  assert.match(page, /base44\\.entities\\.Project\\.list\\('-updated_date', 100, ownerId\\)/);
  assert.match(page, /base44\.entities\.SavedPaper\.filter\(\{ project_id: chosen\.id \}/);
  assert.match(page, /Showing a bounded sample of 100/);
  assert.match(page, /No conclusion about evidence availability can be drawn/);
  assert.match(page, /Independently verify every scientific statement/);
  assert.match(page, /isSafeLiteratureSourceUrl/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("EYLO Presentations exposes a branded keyboard-first authoring surface", () => {
  const page = readFileSync(new URL("../src/pages/PitchDeckBuilder.jsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(page, /<main className="eylo-page eylo-pitch-deck-page mx-auto/);
  assert.match(page, /aria-labelledby="pitch-deck-title"/);
  assert.match(page, /aria-busy=\{loading \|\| importing\}/);
  assert.match(page, /aria-label="Pitch deck generator"/);
  assert.match(styles, /\.eylo-pitch-deck-page :is\(button, a, input, select, textarea\):focus-visible/);
  assert.match(styles, /box-shadow: 0 0 0 4px hsl\(var\(--ring\) \/ 0\.16\)/);
});

test("EYLO Presentations keeps evidence, owner scope and recovery paths explicit", () => {
  const page = readFileSync(new URL("../src/pages/PitchDeckBuilder.jsx", import.meta.url), "utf8");
  assert.match(page, /expected_user_id: ownerId/);
  assert.match(page, /assertPitchDeckEvidenceReferences/);
  assert.match(page, /MAX_PITCH_REPORT_BYTES/);
  assert.match(page, /Presentation report could not be opened/);
  assert.match(page, /Export PowerPoint/);
  assert.match(page, /Export editable data \(JSON\)/);
  assert.match(page, /gate\.current\.cancel\(\)/);
  assert.match(page, /Local import only/);
});

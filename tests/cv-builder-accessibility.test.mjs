import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("CV Builder exposes a visible focus ring for editor and recovery controls", () => {
  const page = readFileSync(new URL("../src/pages/CvBuilder.jsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(page, /<main className="eylo-page cv-builder-page mx-auto/);
  assert.match(styles, /\.cv-builder-page :is\(button, a, input, select, textarea\):focus-visible/);
  assert.match(styles, /outline: 2px solid hsl\(var\(--ring\)\)/);
  assert.match(styles, /outline-offset: 2px/);
});

test("CV Builder keeps private recovery and export actions reachable", () => {
  const page = readFileSync(new URL("../src/pages/CvBuilder.jsx", import.meta.url), "utf8");
  assert.match(page, /Reload saved versions/);
  assert.match(page, /Export PDF/);
  assert.match(page, /Export DOCX/);
  assert.match(page, /Analyze current CV/);
  assert.match(page, /<form id="cv-editor" aria-label="CV editor"/);
});

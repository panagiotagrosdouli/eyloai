import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Interview Simulator scopes a visible focus ring to its editor controls", () => {
  const page = readFileSync(new URL("../src/pages/ProductWorkbench.jsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(page, /interview-workbench/);
  assert.match(styles, /\.interview-workbench :is\(button, a, input, select, textarea\):focus-visible/);
  assert.match(styles, /outline: 2px solid hsl\(var\(--ring\)\)/);
  assert.match(styles, /outline-offset: 2px/);
});

test("Interview Simulator keeps timer and optional EYRA feedback workflow guarded", () => {
  const page = readFileSync(new URL("../src/pages/ProductWorkbench.jsx", import.meta.url), "utf8");
  assert.match(page, /tool === ['"]interview['"]/);
  assert.match(page, /Start practice timer/);
  assert.match(page, /Ask EYRA for answer feedback/);
  assert.match(page, /controller\.current\?\.abort\(\)/);
  assert.match(page, /Do not invent accomplishments or give a hiring score/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("EYLO Create exposes a consistent keyboard-visible authoring surface", () => {
  const page = readFileSync(new URL("../src/pages/DocumentEditor.jsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(page, /<div className="eylo-page eylo-document-editor-page">/);
  assert.match(styles, /\.eylo-document-editor-page :is\(button, a, input, select, textarea\):focus-visible/);
  assert.match(styles, /#document-body:focus-visible/);
  assert.match(page, /aria-label="Document editing surface"/);
  assert.match(page, /id="document-body"/);
});

test("EYLO Create keeps owner-bound persistence, recovery and EYRA cancellation visible", () => {
  const page = readFileSync(new URL("../src/pages/DocumentEditor.jsx", import.meta.url), "utf8");
  assert.match(page, /expectedUserId: ownerId/);
  assert.match(page, /files\.upload\(payload, \{ description: .+ expectedOwnerId: ownerId \}\)/);
  assert.match(page, /The save could not be confirmed/);
  assert.match(page, /Check EYLO Files/);
  assert.match(page, /Review with EYRA/);
  assert.match(page, /reviewRef\.current\?\.abort\(\)/);
  assert.match(page, /Review suggestions/);
});

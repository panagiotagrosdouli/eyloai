import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("EYLO Files exposes a visible focus ring for file and version controls", () => {
  const page = readFileSync(new URL("../src/pages/EyloFiles.jsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(page, /<div className="eylo-page eylo-files-page">/);
  assert.match(styles, /\.eylo-files-page :is\(button, a, input, select, textarea\):focus-visible/);
  assert.match(styles, /outline: 2px solid hsl\(var\(--ring\)\)/);
  assert.match(styles, /outline-offset: 2px/);
});

test("EYLO Files keeps owner scope, retry recovery and version actions explicit", () => {
  const page = readFileSync(new URL("../src/pages/EyloFiles.jsx", import.meta.url), "utf8");
  assert.match(page, /files\.list\(\{ expectedOwnerId: ownerId \}\)/);
  assert.match(page, /files\.upload\(file, \{ expectedOwnerId: ownerId \}\)/);
  assert.match(page, /files\.addVersion\(fileId, file, ownerId\)/);
  assert.match(page, /aria-label="Choose a file to upload"/);
  assert.match(page, />Retry<\/button>/);
  assert.match(page, /aria-label=\{`Delete \$\{file\.name\} and all versions`\}/);
});

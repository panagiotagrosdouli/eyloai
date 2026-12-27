import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("route failures and unknown destinations share the EYLO recovery shell", () => {
  const boundary = readFileSync(new URL("../src/components/system/RouteErrorBoundary.jsx", import.meta.url), "utf8");
  const notFound = readFileSync(new URL("../src/lib/PageNotFound.jsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(boundary, /eylo-recovery-shell/);
  assert.match(boundary, /<EyraOrb className="h-9 w-9" \/>/);
  assert.match(boundary, /Try again/);
  assert.match(notFound, /eylo-recovery-shell/);
  assert.match(notFound, /Go to EYLO/);
  assert.match(css, /\.eylo-recovery-shell/);
  assert.match(css, /\.eylo-recovery-brand/);
});

test("recovery actions remain accessible and do not expose error details", () => {
  const boundary = readFileSync(new URL("../src/components/system/RouteErrorBoundary.jsx", import.meta.url), "utf8");
  assert.match(boundary, /role="alert"/);
  assert.match(boundary, /aria-live="assertive"/);
  assert.match(boundary, /Check your connection/);
  assert.doesNotMatch(boundary, /this\.state\.error/);
});

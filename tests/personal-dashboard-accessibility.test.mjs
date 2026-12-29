import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("EYLO Personal Dashboard exposes a branded landmark and keyboard-first search", () => {
  const page = readFileSync(new URL("../src/components/dashboard/EyraHome.jsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(page, /<main className="eylo-home unified-home premium-personal-dashboard/);
  assert.match(page, /aria-labelledby="home-title"/);
  assert.match(page, /id="home-title"/);
  assert.match(page, /id="home-research-query"/);
  assert.match(page, /aria-label="Quick workspace actions"/);
  assert.match(styles, /\.premium-personal-dashboard :is\(button, a, textarea, input, select, summary\):focus-visible/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
});

test("EYLO Personal Dashboard keeps recovery and research caveats visible", () => {
  const page = readFileSync(new URL("../src/components/dashboard/EyraHome.jsx", import.meta.url), "utf8");
  assert.match(page, /role="status"/);
  assert.match(page, /EYRA is currently unavailable\. Research search remains accessible\./);
  assert.match(page, /Check original papers before drawing conclusions\./);
  assert.match(page, /Your workspace/);
  assert.match(page, /Browse all tools/);
});

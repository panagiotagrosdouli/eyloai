import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("lazy-route loading keeps EYLO and EYRA visible with an accessible status", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(app, /BrandLogo, \{ EyraOrb \}/);
  assert.match(app, /className="eylo-page-loader"/);
  assert.match(app, /aria-busy="true"/);
  assert.match(app, /role="status" aria-live="polite"/);
  assert.match(app, /Loading your workspace/);
  assert.match(css, /\.eylo-page-loader-card/);
  assert.match(css, /\.eylo-page-loader-eyra/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test("authenticated shell exposes one consistent EYLO workspace and EYRA entry", () => {
  const layout = readFileSync(new URL("../src/components/layout/AppLayout.jsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/components/layout/premium-workspace.css", import.meta.url), "utf8");
  assert.match(layout, /eylo-app-canvas eylo-premium-shell/);
  assert.match(layout, /Ask EYRA/);
  assert.match(layout, /premium-mobile-nav/);
  assert.match(layout, /id="main-content"/);
  assert.match(css, /\.eylo-premium-shell/);
  assert.match(css, /@media \(max-width:639px\)/);
});

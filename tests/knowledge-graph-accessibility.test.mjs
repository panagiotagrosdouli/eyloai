import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("EYLO Knowledge Graph exposes a branded keyboard-first surface", () => {
  const page = readFileSync(new URL("../src/pages/ResearchKnowledgeGraph.jsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(page, /<main className="eylo-page premium-knowledge-graph/);
  assert.match(page, /aria-labelledby="knowledge-graph-title"/);
  assert.match(page, /id="knowledge-graph-title"/);
  assert.match(page, /aria-label="Find a graph node"/);
  assert.match(styles, /\.premium-knowledge-graph :is\(button, a, input, select\):focus-visible/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
});

test("EYLO Knowledge Graph keeps provenance, privacy and recovery visible", () => {
  const page = readFileSync(new URL("../src/pages/ResearchKnowledgeGraph.jsx", import.meta.url), "utf8");
  assert.match(page, /role="alert"/);
  assert.match(page, /onClick=\{loadGraph\}/);
  assert.match(page, /Export displayed topology JSON/);
  assert.match(page, /it will not invent citation or identity matches/);
  assert.match(page, /not a comprehensive map of a research field/);
  assert.match(page, /No source-backed relationships match these filters/);
  assert.match(page, /aria-label="Graph legend"/);
});

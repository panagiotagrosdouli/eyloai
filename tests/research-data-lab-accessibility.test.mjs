import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("EYLO Research Data Lab exposes a branded keyboard-first surface", () => {
  const page = readFileSync(new URL("../src/pages/ResearchDataLab.jsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(page, /<main className="premium-data-lab/);
  assert.match(page, /aria-labelledby="data-lab-title"/);
  assert.match(page, /id="data-lab-title"/);
  assert.match(page, /aria-label="Data Lab tools"/);
  assert.match(styles, /\.premium-data-lab :is\(button, a, input, select, textarea, summary\):focus-visible/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
});

test("EYLO Research Data Lab keeps local data handling and recovery explicit", () => {
  const page = readFileSync(new URL("../src/pages/ResearchDataLab.jsx", import.meta.url), "utf8");
  assert.match(page, /ResearchDataset\.list\('-created_date', 100, catalogOwner\)/);
  assert.match(page, /The file is parsed locally and is not uploaded to EYLO or sent to an AI service/);
  assert.match(page, /accept=".csv,text\/csv"/);
  assert.match(page, /The CSV exceeds the 5 MB limit/);
  assert.match(page, /No formulas are executed/);
  assert.match(page, /role="alert"/);
  assert.match(page, /previous dataset and its analysis settings remain loaded/);
  assert.match(page, /exportCatalog/);
});

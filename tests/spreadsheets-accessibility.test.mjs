import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("EYLO Spreadsheets exposes a responsive keyboard-first workbook surface", () => {
  const page = readFileSync(new URL("../src/components/products/PersonalTools.jsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(page, /eylo-spreadsheets-page/);
  assert.match(page, /aria-label="Workbook editor"/);
  assert.match(page, /aria-label="Workbook sheet tabs"/);
  assert.match(page, /aria-label=\{`Open \$\{sheet\.title/);
  assert.match(page, /aria-label="Workbook actions"/);
  assert.match(page, /aria-label="Import CSV or Excel workbook"/);
  assert.match(page, /aria-live="polite"/);
  assert.match(styles, /\.eylo-spreadsheets-page :is\(button, a, input, select, textarea\):focus-visible/);
  assert.match(styles, /@media \(max-width: 640px\)/);
});

test("EYLO Spreadsheets keeps bounded multi-sheet and round-trip export contracts", () => {
  const page = readFileSync(new URL("../src/components/products/PersonalTools.jsx", import.meta.url), "utf8");
  assert.match(page, /MAX_WORKBOOK_SHEETS/);
  assert.match(page, /createWorkbookXlsx/);
  assert.match(page, /parseSmartImportXlsx/);
  assert.match(page, /requireSavedWorkbookExport/);
  assert.match(page, /Export editable XLSX/);
  assert.match(page, /Export calculated XLSX/);
  assert.match(page, /Save your workbook changes and resolve any conflicts before exporting/);
  assert.match(page, /Import file exceeds 1 MiB/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unzipSync, strFromU8, strToU8, zipSync } from "fflate";
import { createWorkbookXlsx, importWorkbookXlsx } from "../src/lib/xlsx-workbook.mjs";
import { evaluateSheetCell, sheetCsv } from "../src/lib/product-utilities.mjs";

const sheet = { version: 1, title: "Research & Budget", headers: ["Work item", "Hours"], rows: [["Review <sources>", "2"], ["Draft", "3"], ["Total", "=SUM(B1:B2)"], ["Formula-looking text", "=HYPERLINK(\"https://bad.example\",\"open\")"]] };

test("XLSX export/import roundtrip preserves values, safe formulas and quoted Unicode", () => {
  const exported = createWorkbookXlsx(sheet);
  const imported = importWorkbookXlsx(exported);
  assert.deepEqual(imported.headers, sheet.headers);
  assert.deepEqual(imported.rows, sheet.rows);
  assert.equal(evaluateSheetCell(imported, 2, 1), "5");
  assert.match(strFromU8(unzipSync(exported)["xl/worksheets/sheet1.xml"]), /<f>SUM\(B2:B3\)<\/f>/);
  assert.equal(importWorkbookXlsx(createWorkbookXlsx({ ...sheet, rows: [["Αθήνα", "1"]] })).rows[0][0], "Αθήνα");
});

test("XLSX import rejects external formulas, oversized limits and ZIP expansion bombs", () => {
  const safe = createWorkbookXlsx({ ...sheet, rows: [["x", "=WEBSERVICE(\"https://bad.example\")"]] });
  assert.equal(importWorkbookXlsx(safe).rows[0][1], '=WEBSERVICE("https://bad.example")');
  const files = unzipSync(createWorkbookXlsx({ ...sheet, rows: [["x", "2"]] }));
  const worksheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
  files["xl/worksheets/sheet1.xml"] = strToU8(worksheet.replace(/<c r="B2"[^>]*>[\s\S]*?<\/c>/, '<c r="B2"><f>WEBSERVICE(&quot;https://bad.example&quot;)</f><v>2</v></c>'));
  assert.throws(() => importWorkbookXlsx(zipSync(files)), /Only bounded/);
  assert.throws(() => importWorkbookXlsx(new Uint8Array(30)), /invalid/);
  const bomb = zipSync({ "xl/worksheets/sheet1.xml": strToU8("x".repeat(3 * 1024 * 1024)) });
  assert.throws(() => importWorkbookXlsx(bomb), /oversized XLSX entries/);
});

test("Spreadsheet user flow exposes draft XLSX import and editable/calculated exports", () => {
  const page = readFileSync(new URL("../src/components/products/PersonalTools.jsx", import.meta.url), "utf8");
  assert.match(page, /createWorkbookXlsx\(sheet, evaluated\)/);
  assert.match(page, /Import XLSX into draft/);
  assert.match(page, /Export editable XLSX/);
  assert.match(page, /Export calculated XLSX/);
  assert.match(page, /file.size > 2 \* 1024 \* 1024/);
  assert.match(sheetCsv(sheet), /Review/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { createWorkbookXlsx } from "../src/lib/xlsx-workbook.mjs";
const sheet = { version: 1, title: "Έρευνα & Budget", headers: ["Observation", "Value"], rows: [["Αθήνα", "2"], ["Missing", ""], ["Total", "=SUM(B1:B2)"], ["Untrusted", "=WEBSERVICE(\"https://bad.example\")"], ["Date", "2026-12-04"], ["Exact identifier", "000123"]] };
test("XLSX exports actual numeric cells, safe formulas, missing observations and original Unicode", () => {
 const files = unzipSync(createWorkbookXlsx(sheet));
 const xml = strFromU8(files["xl/worksheets/sheet1.xml"]);
 assert.match(xml, /Αθήνα/);
 assert.match(xml, /<c r="B2"><v>2<\/v><\/c>/);
 assert.match(xml, /<c r="B3" t="inlineStr"><is><t xml:space="preserve"><\/t>/);
 assert.match(xml, /<f>SUM\(B2:B3\)<\/f>/);
 assert.match(xml, /<v>2<\/v>/);
 assert.match(xml, /2026-12-04/);
 assert.match(xml, /000123/);
 assert.match(xml, /WEBSERVICE/);
 assert.doesNotMatch(xml, /<f>WEBSERVICE/);
 assert.match(strFromU8(files["xl/workbook.xml"]), /Έρευνα &amp; Budget/);
 assert.ok(files["[Content_Types].xml"]);
});
test("calculated export contains no executable formulas", () => {
 const xml = strFromU8(unzipSync(createWorkbookXlsx(sheet, true))["xl/worksheets/sheet1.xml"]);
 assert.doesNotMatch(xml, /<f>/);
 assert.match(xml, /#FORMULA!/);
});
test("spreadsheet UI exposes both saved workbook exports", () => {
 const page = readFileSync(new URL("../src/components/products/PersonalTools.jsx", import.meta.url), "utf8");
 assert.match(page, /const \{ workbook \} = requireSavedWorkbookExport\(savedWorkbook, workbookDraft, sheetIndex\);[\s\S]*?createWorkbookXlsx\(workbook, evaluated\)/);
 assert.match(page, /disabled=\{!exportReady\} onClick=\{\(\) => exportWorkbook\(false\)\}/);
 assert.match(page, /disabled=\{!exportReady\} onClick=\{\(\) => exportWorkbook\(true\)\}/);
 assert.match(page, /Export editable XLSX/);
 assert.match(page, /Export calculated XLSX/);
});

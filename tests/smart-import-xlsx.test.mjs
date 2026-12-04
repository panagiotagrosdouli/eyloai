import test from 'node:test';
import assert from 'node:assert/strict';
import { strToU8, zipSync } from 'fflate';
import { createWorkbookXlsx } from '../src/lib/xlsx-workbook.mjs';
import { mapSmartImportWorkbook, parseSmartImportXlsx } from '../src/lib/smart-import-csv.mjs';

const workbook = {
  version: 1,
  title: 'Import check',
  headers: ['Identifier', 'Value'],
  rows: [['000123', '2'], ['Blank observation', ''], ['Total', '=SUM(B1:B2)']],
};

test('XLSX import retains visible values and treats formulas as cached text data', () => {
  const parsed = parseSmartImportXlsx(createWorkbookXlsx(workbook));
  assert.deepEqual(parsed.headers, ['Identifier', 'Value']);
  assert.deepEqual(parsed.rows[0], ['000123', '2']);
  assert.deepEqual(parsed.rows[1], ['Blank observation', '']);
  assert.equal(parsed.formulaCells, 1);
  assert.equal(parsed.rows[2][1], '2');
  assert.deepEqual(mapSmartImportWorkbook(parsed, ['ID', 'Measure']).rows, parsed.rows);
});

test('XLSX import rejects oversized decompressed entries before extraction', () => {
  const bomb = zipSync({ 'xl/workbook.xml': strToU8('x'.repeat(4 * 1024 * 1024 + 1)) });
  assert.throws(() => parseSmartImportXlsx(bomb), /oversized archive entry/);
});

test('XLSX import rejects macros and external workbook relationships', () => {
  const files = {
    'xl/workbook.xml': strToU8('<workbook><sheets><sheet name="Visible" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="https://example.org/data.xml" TargetMode="External"/></Relationships>'),
    'xl/worksheets/sheet1.xml': strToU8('<worksheet><sheetData><row><c r="A1" t="inlineStr"><is><t>Header</t></is></c></row><row><c r="A2" t="inlineStr"><is><t>Value</t></is></c></row></sheetData></worksheet>'),
    'xl/vbaProject.bin': strToU8('macro'),
  };
  assert.throws(() => parseSmartImportXlsx(zipSync(files)), /Macro, linked, or embedded/);
});

test('spreadsheet import accepts XLSX and displays the formula safety note', async () => {
  const { readFileSync } = await import('node:fs');
  const page = readFileSync(new URL('../src/components/products/PersonalTools.jsx', import.meta.url), 'utf8');
  assert.match(page, /parseSmartImportXlsx\(bytes\)/);
  assert.match(page, /formulas are never recalculated/);
  assert.match(page, /\.xlsx/);
});

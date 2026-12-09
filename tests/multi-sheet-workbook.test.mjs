import test from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { blankSheet, evaluateWorkbookCell } from '../src/lib/product-utilities.mjs';
import { addWorkbookSheet, replaceWorkbookSheet, removeWorkbookSheet, validateWorkbook, workbookPatch, readWorkbook } from '../src/lib/multi-sheet-workbook.mjs';
import { createWorkbookXlsx } from '../src/lib/xlsx-workbook.mjs';
test('legacy workbook promotion retains data and saves independent sheets', () => {
  const legacy = blankSheet(); legacy.rows[0][0] = 'first';
  const multi = addWorkbookSheet(legacy);
  const next = replaceWorkbookSheet(multi, 1, {...multi.sheets[1], rows: [['2','3','=PRODUCT(A1:B1)']]});
  assert.equal(next.sheets[0].rows[0][0], 'first');
  assert.deepEqual(readWorkbook(workbookPatch({},next)), next);
  assert.equal(removeWorkbookSheet(next,1).sheets.length,1);
  assert.throws(()=>removeWorkbookSheet(legacy,0),/at least one/);
  const zip = unzipSync(createWorkbookXlsx(next));
  assert.match(strFromU8(zip['xl/workbook.xml']), /sheetId="2"/);
  assert.match(strFromU8(zip['xl/worksheets/sheet2.xml']), /PRODUCT\(A2:B2\)/);
  assert.match(strFromU8(zip['xl/worksheets/sheet1.xml']), /first/);
});
test('duplicate sheet names and excessive sheet counts fail closed',()=>{
 const multi=addWorkbookSheet(blankSheet());
 assert.throws(()=>validateWorkbook({...multi,sheets:[multi.sheets[0],multi.sheets[0]]}),/distinct/);
 assert.throws(()=>validateWorkbook({...multi,sheets:Array(9).fill(multi.sheets[0])}),/eight/);
});
test('workbook formulas resolve owner-local cross-sheet ranges, errors and cycles', () => {
  const workbook = {
    version: 2,
    sheets: [
      { version: 1, title: "O'Brien Data", headers: ['Amount'], rows: [['10'], ['20'], ['30']] },
      { version: 1, title: 'Summary', headers: ['Metric', 'Value'], rows: [
        ['Total', "=SUM('O''Brien Data'!A1:A3)"],
        ['Average', "=AVERAGE('O''Brien Data'!A1:A2)"],
        ['Missing sheet', '=SUM(Unknown!A1:A1)'],
      ] },
    ],
  };
  assert.equal(evaluateWorkbookCell(workbook, 1, 0, 1), '60');
  assert.equal(evaluateWorkbookCell(workbook, 1, 1, 1), '15');
  assert.equal(evaluateWorkbookCell(workbook, 1, 2, 1), '#REF!');

  const cycle = { version: 2, sheets: [
    { version: 1, title: 'One', headers: ['Value'], rows: [["=SUM(Two!A1:A1)"]] },
    { version: 1, title: 'Two', headers: ['Value'], rows: [["=SUM(One!A1:A1)"]] },
  ] };
  assert.equal(evaluateWorkbookCell(cycle, 0, 0, 0), '#CYCLE!');
});

test('XLSX exports cross-sheet formulas with translated references and verified cached values', () => {
  const workbook = { version: 2, sheets: [
    { version: 1, title: 'Research Data', headers: ['Value'], rows: [['10'], ['20'], ['30']] },
    { version: 1, title: 'Summary', headers: ['Metric', 'Value'], rows: [['Total', "=SUM('Research Data'!A1:A3)"]] },
  ] };
  const zip = unzipSync(createWorkbookXlsx(workbook));
  const formulaXml = strFromU8(zip['xl/worksheets/sheet2.xml']);
  assert.match(formulaXml, /<f>SUM\(&apos;Research Data&apos;!A2:A4\)<\/f>/);
  assert.match(formulaXml, /<v>60<\/v>/);
  const valuesXml = strFromU8(unzipSync(createWorkbookXlsx(workbook, true))['xl/worksheets/sheet2.xml']);
  assert.doesNotMatch(valuesXml, /<f>/);
  assert.match(valuesXml, /<v>60<\/v>/);
});

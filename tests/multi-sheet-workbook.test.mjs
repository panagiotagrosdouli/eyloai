import test from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { blankSheet } from '../src/lib/product-utilities.mjs';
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

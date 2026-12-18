import test from 'node:test';
import assert from 'node:assert/strict';
import { blankSheet, validateSheet, evaluateSheetCell, sheetCsv } from '../src/lib/product-utilities.mjs';

test('workbooks reject sparse or nontext cells before save and export', () => {
  const valid = blankSheet();
  for (const sheet of [
    Object.assign([], valid),
    { ...valid, headers: Array(1), rows: [] },
    { ...valid, headers: [['A']], rows: [['1']] },
    { ...valid, rows: Array(1) },
    { ...valid, rows: [Array(3)] },
    { ...valid, rows: [['1', null, '2']] },
  ]) {
    assert.throws(() => validateSheet(sheet), /distinct column labels/);
    assert.throws(() => sheetCsv(sheet), /distinct column labels/);
  }
  assert.equal(validateSheet(valid), valid);
  assert.equal(evaluateSheetCell({ ...valid, rows: [Array(3)] }, 0, 0), '#VALUE!');
});

test('all supported aggregates reject unrepresentable numeric input without changing true zero', () => {
  for (const op of ['SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT', 'MEDIAN', 'PRODUCT']) {
    for (const value of ['1e-400', '-1e-400', '9e999']) {
      const sheet = { ...blankSheet(), rows: [[value, '2', '='+op+'(A1:B1)'], ['=SUM(C1:C1)', '', '']] };
      assert.equal(evaluateSheetCell(sheet, 0, 2), '#VALUE!');
      assert.equal(evaluateSheetCell(sheet, 1, 0), '#VALUE!');
    }
    for (const value of ['0', '-0.00', '0e-400', '+0E999']) {
      const sheet = { ...blankSheet(), rows: [[value, '', '='+op+'(A1:B1)']] };
      assert.equal(evaluateSheetCell(sheet, 0, 2), op === 'COUNT' ? '1' : '0');
    }
  }
  const subnormal = { ...blankSheet(), rows: [['5e-324', '', '=SUM(A1:A1)']] };
  assert.equal(evaluateSheetCell(subnormal, 0, 2), '5e-324');
});

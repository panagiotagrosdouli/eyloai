import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateSheetCell } from '../src/lib/product-utilities.mjs';
const evaluate = (values, formula) => evaluateSheetCell({ headers: ['A', 'B'], rows: values.map((value, i) => [value, i === 0 ? formula : '']) }, 0, 1);
test('spreadsheet counts, medians and products evaluate numeric ranges', () => {
  assert.equal(evaluate(['3','1','2'], '=COUNT(A1:A3)'), '3');
  assert.equal(evaluate(['3','1','2'], '=MEDIAN(A1:A3)'), '2');
  assert.equal(evaluate(['4','2','','6','8'], '=MEDIAN(A1:A5)'), '5');
  assert.equal(evaluate(['-2','3','4'], '=PRODUCT(A1:A3)'), '-24');
  assert.equal(evaluate(['1e308','1e308'], '=MEDIAN(A1:A2)'), '1e+308');
});
test('new formulas retain explicit blank, text, reference and overflow handling', () => {
  assert.equal(evaluate(['',''], '=COUNT(A1:A2)'), '0');
  assert.equal(evaluate(['',''], '=MEDIAN(A1:A2)'), '#EMPTY!');
  assert.equal(evaluate(['2','text'], '=COUNT(A1:A2)'), '#VALUE!');
  assert.equal(evaluate(['2','3'], '=PRODUCT(A1:A3)'), '#REF!');
  assert.equal(evaluate(['1e308','1e308'], '=PRODUCT(A1:A2)'), '#VALUE!');
  assert.equal(evaluate(['2','3'], '=COUNT(B1:B2)'), '#CYCLE!');
});

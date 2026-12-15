import test from 'node:test';
import assert from 'node:assert/strict';
import { adjustResearchPValues, parseResearchPValues } from '../src/lib/research-data-multiplicity.mjs';

// statsmodels 0.14.6 multipletests reference vectors (including tied and boundary values).
const pValues = [.01, .04, .03, .002, .04, 1, 0];
const references = {
  bonferroni: [.07, .28, .21, .014, .28, 1, 0],
  holm: [.05, .12, .12, .012, .12, 1, 0],
  'fdr-bh': [.023333333333333334, .04666666666666667, .04666666666666667, .007, .04666666666666667, 1, 0],
  'fdr-by': [.0605, .121, .121, .01815, .121, 1, 0],
};
test('all four methods match independent reference vectors in original order', () => {
  for (const [method, expected] of Object.entries(references)) {
    const result = adjustResearchPValues({ pValues, method });
    assert.equal(result.familySize, pValues.length);
    result.rows.forEach((row, i) => {
      assert.equal(row.index, i + 1);
      assert.equal(row.rawP, pValues[i]);
      assert.ok(Math.abs(row.adjustedP - expected[i]) < 1e-14);
      assert.equal(row.reject, expected[i] <= .05);
    });
  }
});
test('adjusted values are monotonic in ranked order, ties agree, and one test is unchanged', () => {
  for (const method of Object.keys(references)) {
    const rows = adjustResearchPValues({ pValues, method }).rows.sort((a,b) => a.rawP - b.rawP);
    rows.forEach((row,i) => {
      assert.ok(row.adjustedP >= row.rawP - 1e-15 && row.adjustedP <= 1);
      if(i) assert.ok(row.adjustedP >= rows[i-1].adjustedP);
      if(i && row.rawP === rows[i-1].rawP) assert.equal(row.adjustedP, rows[i-1].adjustedP);
    });
    assert.equal(adjustResearchPValues({pValues:[.05],method}).rows[0].adjustedP,.05);
  }
});
test('invalid methods, alpha, sparse arrays, oversized families and malformed probabilities fail closed', () => {
  for(const patch of [{method:'constructor'},{method:'unknown'},{alpha:0},{alpha:1},{alpha:'0.05'},{pValues:[]},{pValues:new Array(2)},{pValues:Array(1001).fill(.1)},{pValues:[NaN]},{pValues:[Infinity]},{pValues:[-.1]},{pValues:[1.1]},{pValues:['0.1']}]) assert.throws(()=>adjustResearchPValues({pValues,...patch}));
});
test('explicit one-per-line parser preserves zeros and rejects omissions and underflow', () => {
  assert.deepEqual(parseResearchPValues('0\r\n.05\n1e-4\n1'),[0,.05,.0001,1]);
  for(const input of ['', '0.1\n\n0.2','0.1,0.2','NaN','1e-999','1.2','-0.1','0x1']) assert.throws(()=>parseResearchPValues(input));
});

test('BY reports FDR under arbitrary dependence and is no less conservative than BH', () => {
  const by = adjustResearchPValues({pValues,method:'fdr-by'});
  const bh = adjustResearchPValues({pValues,method:'fdr-bh'});
  assert.equal(by.errorRate,'FDR');
  assert.match(by.assumptions,/arbitrary dependence/);
  by.rows.forEach((row,i)=>assert.ok(row.adjustedP >= bh.rows[i].adjustedP));
});

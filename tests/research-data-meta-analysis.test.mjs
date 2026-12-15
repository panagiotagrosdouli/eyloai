import test from 'node:test';
import assert from 'node:assert/strict';
import { researchCommonEffectMetaAnalysis } from '../src/lib/research-data-meta-analysis.mjs';
const dataset = rows => ({ headers: ['study', 'effect', 'se'], rows });
const fit = (rows, extra = {}) => researchCommonEffectMetaAnalysis(dataset(rows), 'study', 'effect', 'se', { confirmed: true, minimumCellSize: 1, ...extra });
const close = (x, y) => assert.ok(Math.abs(x-y) < 1e-10);
test('equal precision estimates match analytical common-effect synthesis', () => {
  const r = fit([['a', 1, 1], ['b', 3, 1]]);
  assert.equal(r.available, true); close(r.effect, 2); close(r.standardError, Math.sqrt(0.5)); close(r.q, 2); close(r.iSquared, 50); close(r.lower, 2 - 1.959963984540054 / Math.sqrt(2));
});
test('unequal precision weights the more precise estimate', () => {
  const r = fit([['a', 1, 1], ['b', 3, 2]]);
  close(r.effect, 1.4); close(r.standardError, Math.sqrt(0.8)); close(r.q, 0.8); assert.equal(r.iSquared, 0);
});
test('fails closed on duplicate IDs, invalid cells, disclosure threshold and missing consent', () => {
  for (const rows of [[['a',1,1],['A',3,1]], [['a',1,0],['b',3,1]], [['a','',1],['b',3,1]], [['a',1,1]]]) assert.equal(fit(rows).available,false);
  const rows = [['a',1,1],['b',3,1]];
  assert.equal(fit(rows,{minimumCellSize:5}).available,false);
  assert.equal(fit(rows,{confirmed:false}).available,false);
});
test('numerical overflow and unresolvable uncertainty are not presented as success', () => {
  assert.equal(fit([['a',1e308,1],['b',-1e308,1]]).available,false);
  assert.equal(fit([['a',1,1e-200],['b',3,1e200]]).available,false);
});

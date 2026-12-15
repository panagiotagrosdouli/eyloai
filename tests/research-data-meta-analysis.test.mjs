import test from 'node:test';
import assert from 'node:assert/strict';
import { researchCommonEffectMetaAnalysis, researchMetaAnalysisSensitivity, researchFunnelPlot } from '../src/lib/research-data-meta-analysis.mjs';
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

test('DL estimates positive heterogeneity and matches a hand-calculated unequal-weight example', () => {
  const r = fit([['a', 1, 1], ['b', 5, 2]], { model: 'random-dl' });
  assert.equal(r.available, true);
  close(r.q, 3.2); close(r.tauSquared, 5.5);
  close(r.effect, 2.625); close(r.standardError, Math.sqrt(6.5 * 9.5 / 16));
  close(r.iSquared, 68.75);
});
test('zero heterogeneity reduces random-effects to common-effect estimate', () => {
  const rows = [['a', 1, 1], ['b', 1.5, 2], ['c', 1, 1]];
  const common = fit(rows), random = fit(rows, { model: 'random-dl' });
  assert.equal(random.tauSquared, 0);
  close(common.effect, random.effect); close(common.standardError, random.standardError);
});
test('random-effects uses same fail-closed data and confirmation boundaries', () => {
  assert.equal(fit([['a', 1, 1], ['a', 3, 1]], { model: 'random-dl' }).available, false);
  assert.equal(fit([['a', 1, 1], ['b', 3, 1]], { model: 'random-dl', confirmed: false }).available, false);
  assert.equal(fit([['a', 1, 1], ['b', 3, 1]], { model: 'unknown' }).available, false);
});

const sensitivity = (rows, extra = {}) => researchMetaAnalysisSensitivity(dataset(rows), 'study', 'effect', 'se', { confirmed: true, minimumCellSize: 1, ...extra });
test('leave-one-out reports analytical range and no study identifiers', () => {
  const r = sensitivity([['private-a', 1, 1], ['private-b', 3, 1], ['private-c', 5, 1]]);
  assert.equal(r.available, true); assert.equal(r.analyses, 3);
  close(r.minimumEffect, 2); close(r.maximumEffect, 4); close(r.maxAbsoluteShift, 1);
  assert.ok(!JSON.stringify(r).includes('private-'));
});
test('leave-one-out refits the random effects model and is order invariant', () => {
  const rows = [['a', 1, 1], ['b', 5, 2], ['c', 8, 1]];
  const options = { model: 'random-dl' };
  const expected = rows.map((_, i) => fit(rows.filter((_, j) => i !== j), options).effect);
  const r = sensitivity(rows, options), reversed = sensitivity([...rows].reverse(), options);
  close(r.minimumEffect, Math.min(...expected)); close(r.maximumEffect, Math.max(...expected));
  close(r.minimumEffect, reversed.minimumEffect); close(r.maximumEffect, reversed.maximumEffect);
});
test('leave-one-out respects confirmation, disclosure, duplicates and work bound', () => {
  const rows = [['a',1,1], ['b',3,1], ['c',5,1]];
  for (const settings of [{confirmed:false}, {minimumCellSize:3}]) assert.equal(sensitivity(rows, settings).available,false);
  assert.equal(sensitivity(rows.slice(0,2)).available,false);
  assert.equal(sensitivity([rows[0],rows[0],rows[2]]).available,false);
  assert.equal(sensitivity(Array.from({length:101},(_,i)=>[String(i),i,1])).available,false);
});

const funnel = (rows, extra = {}) => researchFunnelPlot(dataset(rows), 'study', 'effect', 'se', { confirmed: true, showStudyLevel: true, minimumCellSize: 1, ...extra });
const funnelRows = Array.from({length:10},(_,i)=>['secret-'+i, i-4, i+1]);
test('funnel maps effect to horizontal and increasing SE downward without identifiers', () => {
  const r = funnel(funnelRows);
  assert.equal(r.available,true); assert.equal(r.points.length,10);
  close(r.points[0].x,0); close(r.points[9].x,1); close(r.points[0].y,0.1); close(r.points[9].y,1);
  close(r.referenceEffect,fit(funnelRows).effect);
  assert.ok(!JSON.stringify(r).includes('secret-'));
  assert.match(r.limitation,/No formal test/);
});
test('funnel fails closed for unapproved display, small sample, and invalid studies', () => {
  assert.equal(funnel(funnelRows,{showStudyLevel:false}).available,false);
  assert.equal(funnel(funnelRows,{confirmed:false}).available,false);
  assert.equal(funnel(funnelRows.slice(0,9)).available,false);
  assert.equal(funnel([...funnelRows.slice(0,9),funnelRows[0]]).available,false);
  assert.equal(funnel(funnelRows.map(([id,e])=>[id,e,1])).available,false);
  assert.equal(funnel(funnelRows.map(([id,,se])=>[id,1,se])).available,false);
});
test('funnel reference follows selected random-effects synthesis', () => {
  const r = funnel(funnelRows,{model:'random-dl'});
  assert.equal(r.available,true); close(r.referenceEffect,fit(funnelRows,{model:'random-dl'}).effect);
});


test('Paule–Mandel is available through the synthesis contract and retains consent boundaries', () => {
  const rows = [['a', 1, 1], ['b', 5, 2]];
  const r = fit(rows, { model: 'random-pm' });
  assert.equal(r.available, true);
  assert.equal(r.model, 'random-pm');
  assert.ok(Math.abs(r.tauSquared - 5.5) < 1e-8);
  assert.ok(Math.abs(r.effect - 2.625) < 1e-8);
  assert.match(r.method, /Paule–Mandel/);
  assert.equal(fit(rows, { model: 'random-pm', confirmed: false }).available, false);
});

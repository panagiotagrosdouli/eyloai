import test from 'node:test';
import assert from 'node:assert/strict';
import { planResearchZPower } from '../src/lib/research-data-power.mjs';

// Independent SciPy 1.17.0 norm.sf/norm.cdf reference, cross-checked
// with statsmodels 0.14.6 NormalIndPower for the two-group cases.
const references = [
  ['one-sample', .5, .05, .8, 32, .807430419432557, .795008028401812],
  ['two-independent', .5, .05, .8, 63, .8013023941055795, .795008028401812],
  ['two-independent', .2, .05, .9, 526, .9003400360985622, .8997989711095302],
  ['two-independent', .8, .01, .95, 56, .9512779358667731, .947320041223578],
  ['two-independent', .4, .1, .8, 78, .8032278596845257, .7987449022184763],
  ['one-sample', .15, .001, .99, 1403, .990043138595085, .989989840032834],
];
test('known-variance sample size and achieved/preceding power match independent reference vectors', () => {
  for (const [design, effect, alpha, targetPower, n, achieved, prior] of references) {
    const r = planResearchZPower({ design, effect, alpha, targetPower });
    assert.equal(r.available, true);
    assert.equal(r.perGroup, n);
    assert.equal(r.total, n * (design === 'one-sample' ? 1 : 2));
    assert.ok(Math.abs(r.achievedPower - achieved) < 1e-11);
    assert.ok(Math.abs(r.previousPower - prior) < 1e-11);
    assert.ok(r.achievedPower >= targetPower && r.previousPower < targetPower);
  }
});
test('stricter alpha, higher power and smaller effects require no fewer observations', () => {
  const base = planResearchZPower();
  for (const settings of [{ alpha: .01 }, { targetPower: .95 }, { effect: .2 }]) {
    assert.ok(planResearchZPower(settings).perGroup > base.perGroup);
  }
});
test('unsupported models, nonnumeric or invalid inputs and impossible sample sizes fail closed', () => {
  for (const settings of [{ design: 'paired-t' }, { effect: 0 }, { effect: -1 }, { effect: Infinity }, { effect: '0.5' }, { alpha: 0 }, { alpha: .3 }, { targetPower: NaN }, { targetPower: 1 }, { effect: .000001 }]) {
    assert.equal(planResearchZPower(settings).available, false);
  }
});
test('minimum sample floor is explicit for large known effects', () => {
  const r = planResearchZPower({ effect: 10 });
  assert.equal(r.available, true);
  assert.equal(r.perGroup, 2);
  assert.equal(r.previousPower, null);
  assert.ok(r.achievedPower >= .8);
});

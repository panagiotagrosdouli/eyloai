import test from 'node:test';
import assert from 'node:assert/strict';
import { fitPauleMandel } from '../src/lib/research-data-paule-mandel.mjs';

// Independent statsmodels 0.14.6 combine_effects(method_re='iterated',
// atol=1e-12, maxiter=500) reference cases.
const references = [
  [[1,5],[1,2],5.5,2.625,1.964529205687714],
  [[.2,.8,1.3,-.4,2.1],[.3,.5,.4,.7,.25],.7275426624211491,.8896229100011195,.42796291054322083],
  [[1,1.5,1],[1,2,1],0,1.0555555555555554,.6666666666666666],
  [[-3,1,7,2],[.05,2,.8,4],16.52313528097252,1.6975340468606075,2.245919408602022],
];
const fit = (effects, errors) => fitPauleMandel(effects.map((effect, i) => ({ effect, se: errors[i] })));
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) <= 1e-8 * Math.max(1, Math.abs(expected)), actual + ' != ' + expected);

test('Paule–Mandel agrees with independent reference estimates and estimating equation', () => {
  for (const [effects, errors, tauSquared, mean, se] of references) {
    const result = fit(effects, errors);
    assert.ok(result);
    close(result.tauSquared, tauSquared);
    close(result.effect, mean);
    close(result.standardError, se);
    if (tauSquared > 0) close(result.residualQ, effects.length - 1);
    else assert.ok(result.residualQ <= effects.length - 1);
  }
});
test('positive rescaling and translation preserve the estimating equation', () => {
  const [effects, errors] = references[1];
  const a = fit(effects, errors);
  const b = fit(effects.map(x => 7 * x + 3), errors.map(x => 7 * x));
  close(b.tauSquared, 49 * a.tauSquared);
  close(b.effect, 7 * a.effect + 3);
  close(b.standardError, 7 * a.standardError);
  close(b.residualQ, a.residualQ);
});
test('invalid data and unrepresentable heterogeneity fail closed', () => {
  for (const value of [null, [], [{effect:1,se:1}], [{effect:1,se:0},{effect:2,se:1}], [{effect:NaN,se:1},{effect:2,se:1}], [{effect:-1e308,se:1},{effect:1e308,se:1}]]) assert.equal(fitPauleMandel(value), null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { forestPlotGeometry } from '../src/lib/research-forest-plot.mjs';
const studies = [{ effect: 1, se: 1, id: 'secret' }, { effect: 3, se: 1 }];
const pooled = { available: true, studies: 2, confidenceLevel: 0.95, effect: 2, lower: 0.61409617565, upper: 3.38590382435 };
const plot = (rows = studies, result = pooled) => forestPlotGeometry(rows, result, { confirmed: true });

test('normal study intervals and pooled diamond share one linear axis', () => {
  const r = plot();
  assert.equal(r.available, true);
  assert.equal(r.points.length, 3);
  assert.ok(Math.abs(r.points[0].lower - (1 - 1.959963984540054)) < 1e-12);
  assert.equal(r.points[2].effect, pooled.effect);
  assert.equal(r.points[0].xLower, 0);
  assert.equal(r.points[1].xUpper, 1);
  assert.ok(!JSON.stringify(r).includes('secret'));
});
test('refuses missing confirmation, failed fit, mismatched counts and more than 100 studies', () => {
  assert.equal(forestPlotGeometry(studies, pooled).available, false);
  assert.equal(plot(studies, { ...pooled, available: false }).available, false);
  assert.equal(plot(studies, { ...pooled, studies: 3 }).available, false);
  assert.equal(plot(Array(101).fill(studies[0]), { ...pooled, studies: 101 }).available, false);
});
test('refuses invalid or collapsed intervals', () => {
  assert.equal(plot([{ effect: 1, se: 0 }, studies[1]]).available, false);
  assert.equal(plot([{ effect: 1e200, se: 1 }, studies[1]]).available, false);
  assert.equal(plot(studies, { ...pooled, lower: 2 }).available, false);
});

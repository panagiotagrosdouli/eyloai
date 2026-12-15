import test from 'node:test';
import assert from 'node:assert/strict';
import { funnelPlotGeometry } from '../src/lib/research-funnel-plot.mjs';

const studies = [{ effect: 1, se: 0.5, id: 'secret' }, { effect: 3, se: 1 }];
const pooled = { available: true, studies: 2, effect: 2 };
const plot = (rows = studies, result = pooled) => funnelPlotGeometry(rows, result, { confirmed: true });

test('effect and SE share a linear inverted-precision axis with symmetric descriptive limits', () => {
  const r = plot();
  assert.equal(r.available, true);
  assert.equal(r.points.length, 2);
  assert.equal(r.points[0].y, 0.5);
  assert.equal(r.points[1].y, 1);
  assert.equal(r.maxSe, 1);
  assert.ok(Math.abs(r.min - (2 - 1.959963984540054)) < 1e-12);
  assert.ok(Math.abs(r.centerX - 0.5) < 1e-12);
  assert.equal(r.lowerX, 0);
  assert.equal(r.upperX, 1);
  assert.ok(!JSON.stringify(r).includes('secret'));
});
test('outlying effects extend the axis without clipping points or descriptive limits', () => {
  const r = plot([{ effect: -10, se: 0.5 }, studies[1]]);
  assert.equal(r.available, true);
  assert.equal(r.min, -10);
  assert.equal(r.points[0].x, 0);
  assert.ok(r.lowerX > 0 && r.centerX > r.lowerX && r.upperX > r.centerX);
});
test('requires explicit consent, matching fit and bounded studies', () => {
  assert.equal(funnelPlotGeometry(studies, pooled).available, false);
  assert.equal(plot(studies, { ...pooled, available: false }).available, false);
  assert.equal(plot(studies, { ...pooled, studies: 3 }).available, false);
  assert.equal(plot(Array(101).fill(studies[0]), { ...pooled, studies: 101 }).available, false);
});
test('rejects invalid SE and unrepresentable axes', () => {
  assert.equal(plot([{ effect: 1, se: 0 }, studies[1]]).available, false);
  assert.equal(plot([{ effect: 1, se: Infinity }, studies[1]]).available, false);
  assert.equal(plot(studies, { ...pooled, effect: 1e200 }).available, false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildResearchFigureSvg } from '../src/lib/research-figure.mjs';

test('editable SVG preserves chart values, negative bars, and accessible labels', () => {
  const svg = buildResearchFigureSvg('score <final>', [
    { row: 2, value: 4.5 },
    { row: 5, value: -2 },
  ]);
  assert.match(svg, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /score &lt;final&gt; values by row/);
  assert.match(svg, /Shows 2 numeric observations/);
  assert.match(svg, /Row 2: 4\.5/);
  assert.match(svg, /Row 5: -2/);
  assert.match(svg, /<text[^>]*>5<\/text>/);
  assert.equal((svg.match(/<rect x=/g) || []).length, 2);
  const labeled = buildResearchFigureSvg('score', [{ row: 1, value: 3 }], { title: 'Change <over time>', yAxisLabel: 'Mass (kg)' });
  assert.match(labeled, /<title id="figure-title">Change &lt;over time&gt;<\/title>/);
  assert.match(labeled, />Mass \(kg\)<\/text>/);
  assert.match(labeled, /Values are not converted/);
});

test('figure export rejects invalid, empty, and over-limit chart input', () => {
  assert.throws(() => buildResearchFigureSvg('', [{ row: 1, value: 1 }]), /label/);
  assert.throws(() => buildResearchFigureSvg('score', []), /At least one/);
  assert.throws(() => buildResearchFigureSvg('score', [{ row: 1, value: 1 }], { title: ' ' }), /title and y-axis/);
  assert.throws(() => buildResearchFigureSvg('score', [{ row: 1, value: Infinity }]), /finite value/);
  assert.throws(() => buildResearchFigureSvg('score', Array.from({ length: 81 }, (_, index) => ({ row: index + 1, value: index }))), /at most 80/);
});

test('Research Data Lab offers SVG export for the same values displayed in the chart', () => {
  const ui = readFileSync(new URL('../src/pages/ResearchDataLab.jsx', import.meta.url), 'utf8');
  assert.match(ui, /buildResearchFigureSvg\(selectedChartColumn, plottedRows, \{ title: displayedFigureTitle, yAxisLabel: displayedFigureYAxis \}\)/);
  assert.match(ui, /aria-label=\{`Bar chart of \$\{displayedFigureYAxis\} by row number`\}/);
  assert.match(ui, /Export editable SVG/);
  assert.match(ui, /aria-label="Y-axis label or units"/);
  assert.match(ui, /Labels change the figure only; EYLO does not convert or verify dataset units/);
});

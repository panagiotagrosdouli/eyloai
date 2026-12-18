import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildResearchFigureSvg, researchFigureScale, defaultResearchFigureTitle } from '../src/lib/research-figure.mjs';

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

test('finite extreme values and zero produce finite proportional geometry', () => {
  for (const values of [[-Number.MAX_VALUE, 0, Number.MAX_VALUE], [0, Number.MIN_VALUE], [0, 0], [-4, -2, 0]]) {
    const rows = values.map((value, index) => ({ row: index + 1, value }));
    const scale = researchFigureScale(rows);
    assert.equal(scale.bar(0).height, 0);
    for (const value of values) {
      const bar = scale.bar(value);
      assert.ok(Number.isFinite(bar.top) && Number.isFinite(bar.height));
      assert.ok(bar.top >= 0 && bar.height >= 0 && bar.top + bar.height <= 1 + Number.EPSILON);
    }
    const svg = buildResearchFigureSvg('Μάζα', rows);
    assert.doesNotMatch(svg, /(?:NaN|Infinity)/);
    assert.match(svg, /height="0"[^>]*><title>Row \d+: 0<\/title>/);
  }
  const extreme = researchFigureScale([{ row: 1, value: -Number.MAX_VALUE }, { row: 2, value: Number.MAX_VALUE }]);
  assert.equal(extreme.bar(Number.MAX_VALUE).height, 0.5);
  assert.equal(extreme.bar(-Number.MAX_VALUE).height, 0.5);
  assert.equal(extreme.zero, 0.5);
});

test('maximum-length column labels have a bounded consistent default title', () => {
  const label = 'a'.repeat(185) + '😀' + 'b'.repeat(13);
  const title = defaultResearchFigureTitle(label);
  assert.ok(title.length <= 200);
  assert.match(title, / values by row$/);
  assert.doesNotMatch(title, /[\uD800-\uDBFF] /u);
  const svg = buildResearchFigureSvg(label, [{row:1,value:2}]);
  assert.ok(svg.includes(title));
  assert.match(svg,/Displayed observations: 1 \(maximum 80\)/);
  assert.match(svg,/Equal spacing; missing rows are omitted/);
  assert.match(svg,/Not an aggregate or a representative sample/);
});
test('row identity and file order must be unambiguous in figures', () => {
  for (const rows of [[{row:2,value:1},{row:2,value:5}],[{row:4,value:1},{row:1,value:5}],[null]]) {
    assert.throws(() => buildResearchFigureSvg('score',rows),/row number|increasing file order/);
  }
  assert.match(buildResearchFigureSvg('score',[{row:2,value:1},{row:8,value:5}]),/Observed row \(file order\)/);
});

test('sparse observation arrays cannot silently produce invalid chart geometry', () => {
  for (const rows of [Array(1), [{ row: 1, value: 1 }, , { row: 3, value: 2 }]]) {
    assert.throws(() => researchFigureScale(rows), /row number/);
    assert.throws(() => buildResearchFigureSvg('score', rows), /row number/);
  }
});

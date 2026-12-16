import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/pages/ResearchDataLab.jsx', import.meta.url), 'utf8');

test('successful dataset replacement and clearing reset dataset-specific controls', () => {
  const match = source.match(/const resetDatasetAnalysis = \(\) => \{([\s\S]*?)\n  \};/);
  assert.ok(match, 'Expected one dataset reset routine');
  const state = { revision: 7, column: 'old', nullMean: '42', comparison: ['old'], labels: {title:'old'}, error:'old' };
  const names = ['setDatasetRevision', 'setTestColumn', 'setTestNullMean', 'setComparisonColumns', 'setFigureLabels', 'setFigureError'];
  const setters = [fn => { state.revision = fn(state.revision); }, v => { state.column = v; }, v => { state.nullMean = v; }, v => { state.comparison = v; }, v => { state.labels = v; }, v => { state.error = v; }];
  new Function(...names, match[1])(...setters);
  assert.deepEqual(state, { revision: 8, column: '', nullMean: '', comparison: [], labels: {title:'', yAxisLabel:''}, error:'' });
  assert.match(source, /setDataset\(result\);[\s\S]*?resetDatasetAnalysis\(\);\s*setChartColumn\(firstNumeric\)/);
  assert.match(source, /const clearData = \(\) => \{[\s\S]*?setDataset\(null\);[\s\S]*?resetDatasetAnalysis\(\)/);
});

test('each successfully loaded dataset owns a fresh subtree even without a fingerprint', () => {
  assert.match(source, /<React.Fragment key=\{datasetRevision\}>/);
  assert.match(source, /<ResearchNotebookExport key=\{datasetRevision\}/);
  assert.match(source, /const \[datasetRevision, setDatasetRevision\] = useState\(0\)/);
  assert.doesNotMatch(source, /<CommonEffectMetaAnalysis key=\{filename/);
});

test('null mean is explicitly entered per dataset and unavailable results cannot be exported', () => {
  assert.match(source, /const \[testNullMean, setTestNullMean\] = useState\(''\)/);
  assert.match(source, /const exportOneSampleTest = \(\) => \{\s*if \(!oneSampleTest.available\) return/);
  assert.match(source, /disabled=\{!oneSampleTest.available\} onClick=\{exportOneSampleTest\}/);
});

test('unsuccessful replacement preserves the previous analysis and identifies it in the UI', () => {
  assert.match(source, /The previous dataset and its analysis settings remain loaded/);
  assert.match(source, /The analysis below still belongs to the currently loaded CSV/);
  const load = source.slice(source.indexOf('const loadFile ='), source.indexOf('const clearData ='));
  assert.ok(load.indexOf('resetDatasetAnalysis();') > load.indexOf('setDataset(result);'));
  assert.doesNotMatch(load.slice(load.lastIndexOf('} catch (cause)'), load.indexOf('} finally')), /resetDatasetAnalysis\(/);
});

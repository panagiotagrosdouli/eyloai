import test from 'node:test';
import assert from 'node:assert/strict';
import { exportEvidenceMatrixCsv, getEvidenceMatrixRows, NOTE_FIELDS } from '../src/lib/evidence-matrix.mjs';

const papers = [
  { id: 'a', title: 'A "quoted" paper', authors: 'Lee, Kim', year: 2024, url: 'https://doi.org/10/a' },
  { id: 'b', title: 'Second paper', authors: 'Rao', year: 2021, url: 'https://openalex.org/W2' },
];

test('matrix rows contain only selected saved papers and their manual notes', () => {
  const rows = getEvidenceMatrixRows(papers, ['b', 'unknown', 'b'], { b: { findings: 'Mixed results' } });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].paper, papers[1]);
  assert.equal(rows[0].notes.findings, 'Mixed results');
  assert.equal(rows[0].notes.limitations, '');
});

test('matrix gracefully handles empty saved-paper data', () => {
  assert.deepEqual(getEvidenceMatrixRows(undefined, ['a']), []);
  assert.deepEqual(getEvidenceMatrixRows(papers, undefined), []);
});

test('CSV export preserves quotes and escapes spreadsheet formulas', () => {
  const rows = getEvidenceMatrixRows(papers, ['a'], { a: { study_design: '=HYPERLINK("x")', findings: 'Uses "matched" controls' } });
  const csv = exportEvidenceMatrixCsv(rows);
  assert.match(csv, /"A ""quoted"" paper"/);
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.match(csv, /"Uses ""matched"" controls"/);
  assert.equal(NOTE_FIELDS.length, 4);
});

test('CSV protects formula prefixes after BOM and line breaks', () => {
  const csv=exportEvidenceMatrixCsv(getEvidenceMatrixRows(papers,['a'],{a:{findings:'\uFEFF\n=1+1'}}));
  assert.ok(csv.includes('"\'\uFEFF\n=1+1"'));
});


test('invalid selection identities cannot select a different saved paper', () => {
  for (const id of [['a'], { toString: () => 'a' }, true, null, undefined]) {
    assert.deepEqual(getEvidenceMatrixRows(papers, [id]), []);
  }
  assert.deepEqual(getEvidenceMatrixRows([{ id: ['a'], title: 'Wrong paper' }], ['a']), []);
  assert.equal(getEvidenceMatrixRows([{ id: 7, title: 'Legacy integer ID' }], ['7']).length, 1);
  assert.deepEqual(getEvidenceMatrixRows([{ id: 'NaN' }], [NaN]), []);
  assert.deepEqual(getEvidenceMatrixRows([{ id: '' }], ['']), []);
});

test('only own textual annotations are associated with selected papers', () => {
  const inherited = Object.create({ a: { findings: 'Inherited note' } });
  assert.equal(getEvidenceMatrixRows(papers, ['a'], inherited)[0].notes.findings, '');
  const notes = Object.create({ findings: 'Inherited field' });
  notes.dataset = 'Registered cohort';
  const row = getEvidenceMatrixRows(papers, ['a'], { a: notes })[0];
  assert.equal(row.notes.findings, '');
  assert.equal(row.notes.dataset, 'Registered cohort');
  assert.equal(getEvidenceMatrixRows(papers, ['a'], { a: { findings: ['Wrong type'] } })[0].notes.findings, '');
});

test('CSV skips malformed rows and does not invent missing manual evidence', () => {
  const csv = exportEvidenceMatrixCsv([null, {}, { paper: papers[0], notes: null },
    { paper: papers[1], notes: { findings: { unexpected: true } } }]);
  assert.equal(csv.split('\r\n').length, 3);
  assert.ok(csv.includes('A ""quoted"" paper'));
  assert.ok(csv.includes('Second paper'));
  assert.ok(csv.includes('Not recorded'));
  assert.ok(!csv.includes('[object Object]'));
  assert.ok(!csv.includes('unexpected'));
});

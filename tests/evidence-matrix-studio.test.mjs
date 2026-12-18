import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEvidenceMatrixPrompt,
  EVIDENCE_MATRIX_SCHEMA,
  exportEvidenceMatrixStudioCsv,
  hasEvidenceMatrixSaveReceipt,
  validateEvidenceMatrixDraft,
  evidenceMatrixCoverage,
} from '../src/lib/evidence-matrix-studio.mjs';

const selected = [
  { id: 'paper-1', title: 'Randomized trial', authors: 'A. Researcher', year: 2024, doi: '10.1234/example', summary: 'The randomized trial enrolled 90 adults and compared treatment with placebo.', url: 'https://doi.org/10.1234/example', project_id: 'project-1' },
  { id: 'paper-2', title: 'Cohort study', summary: '', url: 'https://openalex.org/W123', project_id: 'project-1' },
];
const row = paper_id => ({ paper_id, study_design: 'Randomized trial', dataset: '90 adults', findings: 'The record reports an improvement.', limitations: 'Not reported in the available record.' });

test('EYRA prompt contains only selected source records and warns against inference', () => {
  const prompt = buildEvidenceMatrixPrompt('Does treatment improve outcome?', selected.slice(0, 1));
  assert.match(prompt, /Do not create sources, citations, identifiers/);
  assert.match(prompt, /paper-1/);
  assert.doesNotMatch(prompt, /paper-2/);
  assert.doesNotMatch(prompt, /10\.1234\/example.*https:\/\/doi\.org/);
  assert.deepEqual(EVIDENCE_MATRIX_SCHEMA.required, ['rows']);
});

test('accepts only complete draft rows tied to the selected records', () => {
  const valid = validateEvidenceMatrixDraft({ rows: [row('paper-1'), row('paper-2')] }, selected);
  assert.equal(valid.length, 2);
  assert.equal(valid[0].paper_id, 'paper-1');
  assert.equal(valid[0].findings, 'The record reports an improvement.');
});

test('rejects fabricated, duplicated, missing, and malformed source rows', () => {
  assert.throws(() => validateEvidenceMatrixDraft({ rows: [row('fabricated'), row('paper-2')] }, selected), /source reference/);
  assert.throws(() => validateEvidenceMatrixDraft({ rows: [row('paper-1'), row('paper-1')] }, selected), /source reference/);
  assert.throws(() => validateEvidenceMatrixDraft({ rows: [row('paper-1')] }, selected), /every selected publication/);
  assert.throws(() => validateEvidenceMatrixDraft({ rows: [{ ...row('paper-1'), findings: null }, row('paper-2')] }, selected), /invalid matrix field/);
});

test('save success requires the full matrix receipt for the same private project', () => {
  const matrix = { research_question: 'Question?', selected_paper_ids: ['paper-1'], annotations: { 'paper-1': { findings: 'Reviewed' } }, ai_draft: null };
  assert.equal(hasEvidenceMatrixSaveReceipt({ id: 'project-1', evidence_matrix: { ...matrix, annotations: { 'paper-1': { findings: 'Reviewed' } } } }, 'project-1', matrix), true);
  assert.equal(hasEvidenceMatrixSaveReceipt({ id: 'project-2', evidence_matrix: matrix }, 'project-1', matrix), false);
  assert.equal(hasEvidenceMatrixSaveReceipt({ id: 'project-1', evidence_matrix: { ...matrix, selected_paper_ids: [] } }, 'project-1', matrix), false);
  assert.equal(hasEvidenceMatrixSaveReceipt({ id: 'project-1', evidence_matrix: { research_question: matrix.research_question } }, 'project-1', matrix), false);
});

test('CSV contains real source provenance and editable draft and researcher fields', () => {
  const csv = exportEvidenceMatrixStudioCsv({
    question: 'Does treatment improve outcome?',
    rows: [{ paper: selected[0], draft: row('paper-1'), notes: { findings: '=HYPERLINK("unsafe")' } }],
  });
  assert.match(csv, /Recorded source URL \(not independently verified\)/);
  assert.match(csv, /https:\/\/doi\.org\/10\.1234\/example/);
  assert.match(csv, /Study design \(editable EYRA draft\)/);
  assert.match(csv, /Key findings \(researcher note\)/);
  assert.match(csv, /'=HYPERLINK/);
});

test('AI evidence validation rejects empty, oversized and non-string source identifiers', () => {
  for (const bad of [{...row('paper-1'), findings:' '},{...row('paper-1'), findings:'x'.repeat(2001)},{...row('paper-1'), paper_id:1}]) {
    assert.throws(() => validateEvidenceMatrixDraft({rows:[bad,row('paper-2')]},selected),/invalid matrix field|invalid source reference/);
  }
  assert.throws(() => validateEvidenceMatrixDraft({rows:[]},[selected[0],selected[0]]),/Duplicate selected/);
  assert.throws(() => buildEvidenceMatrixPrompt('Question',Array(21).fill(selected[0])),/1 to 20/);
  const csv=exportEvidenceMatrixStudioCsv({question:'Question',rows:[{paper:selected[0],notes:{findings:'\uFEFF\n=1+1'}}]});
  assert.ok(csv.includes('"\'\uFEFF\n=1+1"'));
});

test('extraction coverage counts notes, drafts and unavailable fields separately', () => {
  const r=evidenceMatrixCoverage([
    {paper:selected[0],notes:{findings:'Read source'},draft:{findings:'Not reported in the available record.'}},
    {paper:selected[1],notes:{findings:' '},draft:{findings:'Drafted'}},
  ],['paper-1','paper-2','not-loaded']);
  assert.equal(r.selected,3); assert.equal(r.loaded,2); assert.equal(r.unresolved,1); assert.equal(r.abstractsAvailable,1);
  assert.deepEqual(r.fields.find(item=>item.field==='findings'),{field:'findings',label:'Key findings',researcherNotes:1,draftFields:2,explicitlyNotReported:1});
  assert.match(r.limitation,/not proof/);
});
test('coverage excludes ambiguous selected records and unrelated rows', () => {
  const r=evidenceMatrixCoverage([{paper:selected[0]},{paper:selected[0]},{paper:selected[1]}],['paper-1','paper-1']);
  assert.equal(r.selected,1); assert.equal(r.loaded,0); assert.equal(r.ambiguous,1); assert.equal(r.unresolved,1);
});

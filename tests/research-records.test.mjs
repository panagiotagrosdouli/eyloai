import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createResearchRecord, validateResearchRecord, readResearchRecords, researchRecordPatch, exportResearchRecords, exportResearchJournalCsv } from '../src/lib/research-records.mjs';
const id = 'a0000000-0000-4000-8000-000000000001';
const entry = (kind = 'journal') => ({ ...createResearchRecord(kind, id, '2026-11-13'), title: 'Private record', observation: 'Observed measurements', hypothesis: 'A testable hypothesis', method: 'Predefined comparison', venue: 'User-supplied venue' });
test('project patches preserve independent workspaces and unknown record metadata', () => {
 const journal = { ...entry(), future_metadata: { preserved: true } };
 const project = { research_journal: [journal], experiment_records: [], unrelated: 'keep' };
 const replacement = { ...journal, interpretation: 'Uncertain' };
 const patch = researchRecordPatch('journal', project, replacement);
 assert.deepEqual(Object.keys(patch), ['research_journal']);
 assert.equal(project.research_journal[0].interpretation, '');
 assert.equal(patch.research_journal[0].future_metadata.preserved, true);
});
test('invalid dates, status, overlong text, unsafe links and unsupported versions fail closed', () => {
 for (const patch of [{ date: '2026-02-30' }, { due_date: '2026-13-01' }, { status: 'verified_by_publisher' }, { title: 'x'.repeat(161) }, { observation: '' }, { source_url: 'javascript:alert(1)' }, { source_url: 'https://secret:password@example.org' }, { version: 2 }, { id: 'bad' }]) assert.throws(() => validateResearchRecord('journal', { ...entry(), ...patch }));
});
test('experiments require observed results to complete and published records require a reference', () => {
 assert.throws(() => validateResearchRecord('experiments', { ...entry('experiments'), status: 'completed' }), /observed result/);
 assert.doesNotThrow(() => validateResearchRecord('experiments', { ...entry('experiments'), status: 'completed', result: 'No difference observed' }));
 assert.throws(() => validateResearchRecord('publications', { ...entry('publications'), status: 'published' }), /reference/);
 assert.doesNotThrow(() => validateResearchRecord('publications', { ...entry('publications'), status: 'published', reference: '10.1234/user-supplied' }));
});
test('Experiment Lab can reference only bounded unique EYLO Files while legacy records remain readable', () => {
 const fileId = 'b0000000-0000-4000-8000-000000000001';
 const experiment = entry('experiments');
 const { file_ids: _defaultFileIds, ...legacy } = experiment;
 assert.deepEqual(readResearchRecords('experiments', { experiment_records: [legacy] })[0].file_ids, undefined);
 assert.deepEqual(validateResearchRecord('experiments', { ...legacy, file_ids: [fileId] }).file_ids, [fileId]);
 for (const file_ids of [[fileId, fileId], ['not-a-file'], Array(21).fill(fileId)]) {
  assert.throws(() => validateResearchRecord('experiments', { ...experiment, file_ids }), /file attachments/);
 }
 const exported = exportResearchRecords('experiments', { id: 'project-id', title: 'Project', experiment_records: [{ ...experiment, file_ids: [fileId] }] });
 assert.deepEqual(exported.records[0].file_ids, [fileId]);
 assert.match(exported.disclosure, /no file bytes are included/);
 const page = readFileSync(new URL('../src/pages/ProjectResearchRecords.jsx', import.meta.url), 'utf8');
 assert.match(page, /privateFiles\.list\(\{ projectId: id \}\)/);
 assert.match(page, /file\.project_id === id/);
 assert.match(page, /file_ids/);
});

test('Research Journal CSV exports only saved validated entries with spreadsheet formula protection', () => {
 const first = { ...entry('journal'), title: 'Field notes, week 2', observation: 'line 1\n"quoted"', interpretation: '=HYPERLINK("https://bad.example")', next_step: '+SUM(A1:A2)', source_url: 'https://example.org/source' };
 const csv = exportResearchJournalCsv({ id: 'project-id', title: 'private', research_journal: [first] });
 assert.match(csv, /^"id","title","date","status","observation","interpretation","next_step","source_url"\r\n/);
 assert.match(csv, /"Field notes, week 2"/);
 assert.match(csv, /"line 1\n""quoted"""/);
 assert.match(csv, /"'=HYPERLINK/);
 assert.match(csv, /"'\+SUM/);
 assert.doesNotMatch(csv, /private|future_metadata/);
 assert.throws(() => exportResearchJournalCsv({ research_journal: [{ ...first, status: 'published' }] }), /supported status/);
 const page = readFileSync(new URL('../src/pages/ProjectResearchRecords.jsx', import.meta.url), 'utf8');
 assert.match(page, /kind === 'journal'.*Export journal CSV/);
 assert.match(page, /exportResearchJournalCsv\(project\)/);
});
test('corrupt, duplicate and over-budget stored collections cannot be silently overwritten', () => {
 for (const rows of [{}, [entry(), entry()], [entry(), { ...entry(), version: 2 }], Array(101).fill(entry())]) assert.throws(() => researchRecordPatch('journal', { research_journal: rows }, entry()));
 const rows = Array.from({ length: 100 }, (_, i) => ({ ...entry(), id: `a0000000-0000-4000-8000-${String(i).padStart(12,'0')}` }));
 assert.throws(() => researchRecordPatch('journal', { research_journal: rows }, { ...entry(), id: 'b0000000-0000-4000-8000-000000000001' }), /100 records/);
 assert.equal(researchRecordPatch('journal', { research_journal: rows }, rows[0]).research_journal.length, 100);
 const richRows = rows.map(row => ({ ...row, observation: 'α'.repeat(6000) }));
 assert.throws(() => readResearchRecords('journal', { research_journal: richRows }), /256 KiB/);
});
test('deletion removes the exact record and portable export is scoped and disclosed', () => {
 const project = { id: 'project-id', title: 'Owner project', research_journal: [entry()], unrelated: 'private other data' };
 assert.deepEqual(researchRecordPatch('journal', project, entry(), true), { research_journal: [] });
 assert.throws(() => researchRecordPatch('journal', {}, entry(), true), /no longer exists/);
 const out = exportResearchRecords('journal', project);
 assert.equal(out.records.length, 1); assert.equal(out.project.id, project.id);
 assert.equal('unrelated' in out, false); assert.match(out.disclosure, /not an immutable/);
 assert.deepEqual(readResearchRecords('experiments', project), []);
 assert.throws(() => readResearchRecords('unknown', project));
});

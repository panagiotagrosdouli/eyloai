import test from 'node:test';
import assert from 'node:assert/strict';
import { createResearchRecord, validateResearchRecord, readResearchRecords, researchRecordPatch, exportResearchRecords, researchDeadlineInventory, researchRecordSourceLink } from '../src/lib/research-records.mjs';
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

import { researchDraftChanged, verifiedResearchWrite } from '../src/lib/research-records.mjs';

test('reload detects edits, deletes and insert collisions without depending on JSON key order', () => {
  const before = { ...entry(), future: { a: 1, b: 2 } };
  assert.equal(researchDraftChanged([{ ...before, future: { b: 2, a: 1 } }], id, before), false);
  assert.equal(researchDraftChanged([{ ...before, observation: 'Changed' }], id, before), true);
  assert.equal(researchDraftChanged([], id, before), true);
  assert.equal(researchDraftChanged([], id, null), false);
  assert.equal(researchDraftChanged([before], id, null), true);
});

test('record confirmations bind the project, owner, version and entire ordered collection', () => {
  const original = { id: 'one', user_id: 'owner', updated_date: '2026-01-01T00:00:00Z' };
  const patch = researchRecordPatch('journal', original, entry());
  const saved = { ...original, ...patch, updated_date: '2026-01-02T00:00:00Z' };
  const verify = changed => verifiedResearchWrite('journal', original, 'owner', patch, { ...saved, ...changed });
  assert.deepEqual(verify({}), [entry()]);
  for (const change of [{ id: 'two' }, { user_id: 'other' }, { updated_date: original.updated_date },
    { updated_date: 'invalid' }, { research_journal: [] }, { research_journal: [{ ...entry(), title: 'Unexpected' }] }]) {
    assert.throws(() => verify(change), /could not be confirmed/);
  }
  const deletion = researchRecordPatch('journal', saved, entry(), true);
  assert.throws(() => verifiedResearchWrite('journal', saved, 'owner', deletion, { ...original, updated_date: '2026-01-03T00:00:00Z' }));
  for (const key of ['constructor', 'toString', '__proto__']) assert.throws(() => readResearchRecords(key, {}));
});

test('deadline inventory keeps accepted manuscripts actionable and omits terminal records', () => {
  const records = [
    {...entry('publications'),status:'revision',due_date:'2026-12-14'},
    {...entry('publications'),id:'b0000000-0000-4000-8000-000000000001',status:'accepted',due_date:'2026-12-15'},
    {...entry('publications'),id:'c0000000-0000-4000-8000-000000000001',status:'published',reference:'DOI supplied by user',due_date:'2026-12-16'},
    {...entry('publications'),id:'d0000000-0000-4000-8000-000000000001',status:'draft',due_date:''},
  ];
  const r=researchDeadlineInventory('publications',{publication_records:records},'2026-12-15');
  assert.equal(r.overdue[0].days,-1);assert.equal(r.upcoming[0].days,0);
  assert.equal(r.withoutDeadline,1);assert.equal(r.closedRecords,1);
  assert.throws(()=>researchDeadlineInventory('publications',{publication_records:records},'2026-02-30'),/Invalid reference/);
});


test('research records reject coerced UUIDs and case-equivalent identity collisions', () => {
  for (const kind of ['journal', 'experiments', 'publications']) {
    const original = entry(kind);
    const alternate = { ...original, id: original.id.toUpperCase() };
    const key = { journal: 'research_journal', experiments: 'experiment_records', publications: 'publication_records' }[kind];
    const project = { [key]: [original] };
    for (const invalid of [[original.id], { toString: () => original.id }]) {
      assert.throws(() => validateResearchRecord(kind, { ...original, id: invalid }), /identifier/);
    }
    assert.throws(() => readResearchRecords(kind, { [key]: [original, alternate] }), /duplicate identifiers/);
    assert.throws(() => researchRecordPatch(kind, project, alternate), /identifier conflicts/);
    assert.throws(() => researchRecordPatch(kind, project, alternate, true), /identifier conflicts/);
    assert.deepEqual(researchRecordPatch(kind, project, original, true), { [key]: [] });
    assert.deepEqual(readResearchRecords(kind, { [key]: [alternate] }), [alternate]);
  }
});


test('legacy ambiguous source links remain editable but cannot be opened or saved unchanged', () => {
  for (const kind of ['journal', 'experiments', 'publications']) {
    const key = { journal: 'research_journal', experiments: 'experiment_records', publications: 'publication_records' }[kind];
    for (const source_url of ['https:///publisher.example/paper', 'https://publisher.example/a\\b', 'https://publisher.example/a\nb', 'https://publisher.example/a b']) {
      const legacy = { ...entry(kind), source_url };
      const project = { [key]: [legacy] };
      assert.deepEqual(readResearchRecords(kind, project), [legacy]);
      assert.equal(researchRecordSourceLink(legacy), '');
      assert.throws(() => researchRecordPatch(kind, project, legacy), /unambiguous HTTPS/);
      assert.deepEqual(researchRecordPatch(kind, project, legacy, true), { [key]: [] });
      const corrected = { ...legacy, source_url: 'https://publisher.example/a%20b' };
      assert.equal(researchRecordSourceLink(corrected), corrected.source_url);
      assert.deepEqual(researchRecordPatch(kind, project, corrected), { [key]: [corrected] });
    }
  }
  assert.equal(researchRecordSourceLink({ source_url: '', doi: '10.1234/abc' }), '');
});

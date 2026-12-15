import test from 'node:test';
import assert from 'node:assert/strict';
import { savePaperSummary } from '../src/lib/paper-summary-persistence.js';

const paper = { id: 'W123', title: 'Evidence in science', authors: 'A. Researcher', year: 2025, url: 'https://example.org/paper' };

test('paper summary save updates the existing library record', async () => {
  const calls = [];
  const entities = { SavedPaper: {
    filter: async (...args) => { calls.push(['filter', ...args]); return [{ id: 'saved-1', source_id: 'W123' }]; },
    update: async (...args) => { calls.push(['update', ...args]); return { id: 'saved-1' }; },
    create: async (...args) => { calls.push(['create', ...args]); },
  } };

  const result = await savePaperSummary({ entities, paper, sourceText: 'Abstract', summary: { findings: 'Finding' } });

  assert.equal(result.id, 'saved-1');
  assert.equal(calls.filter(([kind]) => kind === 'update').length, 1);
  assert.equal(calls.filter(([kind]) => kind === 'create').length, 0);
});

test('paper summary save creates a record when lookup succeeds with no match', async () => {
  const calls = [];
  const entities = { SavedPaper: {
    filter: async () => [],
    update: async () => { throw new Error('unexpected update'); },
    create: async (record) => { calls.push(record); return record; },
  } };

  const result = await savePaperSummary({ entities, paper, sourceText: 'Abstract', summary: { findings: 'Finding' } });

  assert.equal(result.source_id, 'W123');
  assert.equal(result.summary, 'Abstract');
  assert.deepEqual(result.eyra_summary, { findings: 'Finding' });
  assert.equal(calls.length, 1);
});

test('paper summary save does not create a duplicate when lookup fails', async () => {
  let creates = 0;
  const lookupError = new Error('library unavailable');
  const entities = { SavedPaper: {
    filter: async () => { throw lookupError; },
    update: async () => {},
    create: async () => { creates += 1; },
  } };

  await assert.rejects(
    savePaperSummary({ entities, paper, sourceText: 'Abstract', summary: { findings: 'Finding' } }),
    lookupError,
  );
  assert.equal(creates, 0);
});

test('paper summary save attaches an unlinked record but rejects another project association without writing', async () => {
  const updates = [];
  const entities = { SavedPaper: {
    filter: async () => [{ id: 'saved-1', source_id: 'W123', project_id: 'project-a' }],
    update: async (...args) => { updates.push(args); return { id: args[0] }; },
    create: async () => { throw new Error('unexpected create'); },
  } };

  await assert.rejects(() => savePaperSummary({ entities, paper, sourceText: 'Abstract', summary: {}, projectId: 'project-b' }), /already linked to another project/);
  assert.deepEqual(updates, []);

  entities.SavedPaper.filter = async () => [{ id: 'saved-2', source_id: 'W123', project_id: null }];
  await savePaperSummary({ entities, paper, sourceText: 'Abstract', summary: {}, projectId: 'project-b' });
  assert.deepEqual(updates[0], ['saved-2', { eyra_summary: {}, project_id: 'project-b' }]);
});

test('new summary records can be created directly in the selected project', async () => {
  let saved;
  const entities = { SavedPaper: {
    filter: async () => [],
    update: async () => { throw new Error('unexpected update'); },
    create: async (record) => { saved = record; return record; },
  } };
  await savePaperSummary({ entities, paper, sourceText: 'Abstract', summary: {}, projectId: 'project-new' });
  assert.equal(saved.project_id, 'project-new');
});

test('title-only and malformed identifiers never authorize a Library lookup or write', async () => {
  let calls=0;
  const entities={SavedPaper:{filter:async()=>{calls++;return [];},update:async()=>{calls++;},create:async()=>{calls++;}}};
  for(const record of [{title:'Same title'},{title:'Same title',source_id:'Same title'},{title:'Same title',id:['W1']},{title:'Same title',doi:'invalid DOI',url:'javascript:alert(1)'},{title:''}]) {
    await assert.rejects(()=>savePaperSummary({entities,paper:record,sourceText:'Abstract',summary:{}}));
  }
  assert.equal(calls,0);
});
test('ambiguous lookup, conflicting DOI or malformed receipt cannot update or create a summary', async () => {
  let writes=0;
  const selected={...paper,doi:'10.1234/one'};
  for(const matches of [null,[{id:'wrong',source_id:'different'}],[{id:'one',source_id:'W123'},{id:'two',source_id:'W123'}],[{id:'one',source_id:'W123',doi:'10.1234/two'}]]) {
    const entities={SavedPaper:{filter:async()=>matches,update:async()=>{writes++;},create:async()=>{writes++;}}};
    await assert.rejects(()=>savePaperSummary({entities,paper:selected,sourceText:'Abstract',summary:{}}));
  }
  assert.equal(writes,0);
});
test('valid DOI fallback is canonical and never stores executable source links', async () => {
  const entities={SavedPaper:{filter:async()=>[],create:async value=>value}};
  const result=await savePaperSummary({entities,paper:{title:'Study',doi:'https://doi.org/10.1234/ABC',url:'javascript:alert(1)'},sourceText:'Abstract',summary:{}});
  assert.equal(result.source_id,'doi:10.1234/abc');
  assert.equal(result.url,'');
});

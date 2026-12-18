import test from 'node:test';
import assert from 'node:assert/strict';
import { savePaperSummary } from '../src/lib/paper-summary-persistence.js';

const ownerId = 'account-a';
const version = '2026-12-16T09:00:00.123456Z';
const paper = { id: 'W123', title: 'Evidence in science', authors: 'A. Researcher', year: 2025, url: 'https://example.org/paper' };
const summary = { findings: 'Finding' };
const row = (fields = {}) => ({ id: 'saved-1', user_id: ownerId, source_id: 'W123', updated_date: version, ...fields });
const save = (entities, fields = {}) => savePaperSummary({ entities, paper, sourceText: 'Abstract', summary, ownerId, ...fields });

test('paper summary updates an existing Library record using its exact owner and version', async () => {
  const calls = [];
  const existing = row();
  const entities = { SavedPaper: {
    filter: async (...args) => { calls.push(['filter', ...args]); return [existing]; },
    updateIfUnchanged: async (...args) => { calls.push(['cas', ...args]); return row({ eyra_summary: summary }); },
    update: async () => assert.fail('unconditional update'),
    create: async () => assert.fail('unexpected create'),
  } };
  const result = await save(entities);
  assert.equal(result.id, existing.id);
  assert.deepEqual(calls, [
    ['filter', { source_id: 'W123' }, '-created_date', 2, ownerId],
    ['cas', existing.id, { eyra_summary: summary }, version, ownerId],
  ]);
});

test('paper summary creates an owner-bound record only after a successful empty lookup', async () => {
  const calls = [];
  const entities = { SavedPaper: {
    filter: async () => [],
    create: async (record, owner) => { calls.push([record, owner]); return row(record); },
  } };
  const result = await save(entities, { projectId: 'project-new' });
  assert.equal(result.source_id, 'W123');
  assert.equal(result.summary, 'Abstract');
  assert.deepEqual(result.eyra_summary, summary);
  assert.equal(result.project_id, 'project-new');
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1], ownerId);
});

test('lookup failure is never interpreted as an empty Library', async () => {
  const lookupError = new Error('library unavailable');
  const entities = { SavedPaper: {
    filter: async () => { throw lookupError; },
    create: async () => assert.fail('unexpected create'),
  } };
  await assert.rejects(save(entities), lookupError);
});

test('unlinked publication may be attached; another project association is preserved', async () => {
  const updates = [];
  let existing = row({ project_id: 'project-a' });
  const entities = { SavedPaper: {
    filter: async () => [existing],
    updateIfUnchanged: async (...args) => { updates.push(args); return row({ ...args[1] }); },
  } };
  await assert.rejects(save(entities, { projectId: 'project-b' }), /already linked to another project/);
  assert.deepEqual(updates, []);
  existing = row({ project_id: null });
  await save(entities, { projectId: 'project-b' });
  assert.deepEqual(updates, [['saved-1', { eyra_summary: summary, project_id: 'project-b' }, version, ownerId]]);
});

test('concurrent project link, stale edit or deletion is a conflict, never an unconditional retry', async () => {
  for (const change of ['link', 'edit', 'delete']) {
    let current = row({ project_id: null });
    let calls = 0;
    const entities = { SavedPaper: {
      filter: async () => {
        const observed = current;
        current = change === 'delete' ? null : row({
          updated_date: '2026-12-16T09:00:01.000001Z',
          project_id: change === 'link' ? 'project-a' : null,
          eyra_summary: { findings: 'Other tab' },
        });
        return [observed];
      },
      updateIfUnchanged: async (id, patch, expectedVersion, owner) => {
        calls++;
        assert.equal(id, 'saved-1');
        assert.equal(owner, ownerId);
        assert.equal(expectedVersion, version);
        if (!current || current.updated_date !== expectedVersion) throw Object.assign(new Error('stale'), { code: 'ENTITY_CONFLICT' });
        current = { ...current, ...patch };
        return current;
      },
      update: async () => assert.fail('unconditional retry'),
      create: async () => assert.fail('unexpected create'),
    } };
    await assert.rejects(save(entities, { projectId: 'project-b' }), { code: 'ENTITY_CONFLICT' });
    assert.equal(calls, 1);
    if (change === 'link') assert.equal(current.project_id, 'project-a');
    if (change === 'edit') assert.deepEqual(current.eyra_summary, { findings: 'Other tab' });
    if (change === 'delete') assert.equal(current, null);
  }
});

test('guest, stale account and mismatched returned owner are rejected before writes', async () => {
  let reads = 0;
  let writes = 0;
  const entities = { SavedPaper: {
    filter: async () => { reads++; return [row({ user_id: 'account-b' })]; },
    updateIfUnchanged: async () => { writes++; },
    create: async () => { writes++; },
  } };
  await assert.rejects(save(entities, { ownerId: '' }), /Sign in/);
  await assert.rejects(save(entities, { paper: { ...paper, user_id: 'account-b' } }), /account changed/);
  assert.equal(reads, 0);
  await assert.rejects(save(entities), /lookup could not be verified/);
  assert.equal(reads, 1);
  assert.equal(writes, 0);
});

test('session switch reported by owner-scoped repository never falls back to another write', async () => {
  const error = Object.assign(new Error('account changed'), { code: 'ENTITY_OWNER_CHANGED' });
  for (const existing of [false, true]) {
    const rejectOwner = async (...args) => {
      assert.equal(args.at(-1), ownerId);
      throw error;
    };
    const entities = { SavedPaper: {
      filter: async () => existing ? [row()] : [],
      create: existing ? async () => assert.fail('unexpected create') : rejectOwner,
      updateIfUnchanged: existing ? rejectOwner : async () => assert.fail('unexpected update'),
      update: async () => assert.fail('unconditional update'),
    } };
    await assert.rejects(save(entities), error);
  }
});

test('title-only and malformed identifiers never authorize lookup or write', async () => {
  let calls = 0;
  const unexpected = async () => { calls++; throw new Error('unexpected operation'); };
  const entities = { SavedPaper: { filter: unexpected, create: unexpected, updateIfUnchanged: unexpected, update: unexpected } };
  for (const record of [{ title: 'Same title' }, { title: 'Same title', source_id: 'Same title' }, { title: 'Same title', id: ['W1'] }, { title: 'Same title', doi: 'invalid DOI', url: 'javascript:alert(1)' }, { title: '' }]) {
    await assert.rejects(save(entities, { paper: record }));
  }
  assert.equal(calls, 0);
});

test('ambiguous lookup, conflicting DOI or missing version never authorizes a write', async () => {
  for (const matches of [null, [row({ source_id: 'different' })], [row(), row({ id: 'two' })], [row({ doi: '10.1234/two' })], [row({ updated_date: null })]]) {
    let writes = 0;
    const unexpected = async () => { writes++; throw new Error('unexpected write'); };
    const entities = { SavedPaper: {
      filter: async () => matches,
      create: unexpected, updateIfUnchanged: unexpected, update: unexpected,
    } };
    await assert.rejects(save(entities, { paper: { ...paper, doi: '10.1234/one' } }));
    assert.equal(writes, 0);
  }
});

test('valid DOI fallback is canonical and never stores executable source links', async () => {
  const entities = { SavedPaper: { filter: async () => [], create: async value => row(value) } };
  const result = await save(entities, { paper: { title: 'Study', doi: 'https://doi.org/10.1234/ABC', url: 'javascript:alert(1)' } });
  assert.equal(result.source_id, 'doi:10.1234/abc');
  assert.equal(result.url, '');
});

test('wrong write receipts never announce a successful save or trigger another write', async () => {
  const good = row({ project_id: 'project-b', eyra_summary: summary });
  for (const bad of [null, { ...good, id: 'other' }, { ...good, user_id: 'account-b' }, { ...good, source_id: 'other' }, { ...good, project_id: 'project-a' }, { ...good, updated_date: 'invalid' }, { ...good, eyra_summary: {} }]) {
    let writes = 0;
    const entities = { SavedPaper: {
      filter: async () => [row()],
      updateIfUnchanged: async () => { writes++; return bad; },
      create: async () => assert.fail('unexpected create'),
    } };
    await assert.rejects(save(entities, { projectId: 'project-b' }), /confirmation could not be verified/);
    assert.equal(writes, 1);
  }
  const entities = { SavedPaper: { filter: async () => [], create: async () => row({ user_id: 'account-b', eyra_summary: summary }) } };
  await assert.rejects(save(entities), /confirmation could not be verified/);
});

test('receipt JSONB key reordering does not reject the requested summary', async () => {
  const input = { findings: 'Finding', limitations: 'Limit' };
  const entities = { SavedPaper: {
    filter: async () => [row({ project_id: 'project-a' })],
    updateIfUnchanged: async () => row({ project_id: 'project-a', eyra_summary: { limitations: 'Limit', findings: 'Finding' } }),
  } };
  const result = await save(entities, { summary: input });
  assert.equal(result.project_id, 'project-a');
});

test('a concurrent duplicate create is surfaced, not silently retried as an update', async () => {
  const conflict = Object.assign(new Error('duplicate key'), { code: '23505' });
  const entities = { SavedPaper: {
    filter: async () => [],
    create: async () => { throw conflict; },
    updateIfUnchanged: async () => assert.fail('unexpected update'),
  } };
  await assert.rejects(save(entities), conflict);
});

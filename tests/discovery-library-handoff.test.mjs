import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmDiscoveryLibrarySave } from '../src/lib/discovery-library-handoff.mjs';

const paper = { id: 'provider:paper', title: 'Fixture paper' };
const receipt = { id: '20000000-0000-4000-8000-000000000001', user_id: 'owner-a', source_id: paper.id };
const identifyPaper = value => ({ sourceId: value.doi ? 'doi:' + value.doi.replace(/^https:\/\/doi\.org\//, '') : value.id || '' });

function fixture(overrides = {}) {
  const calls = [];
  const entities = {};
  const options = {
    paper, ownerId: 'owner-a', entities, identifyPaper,
    isCurrent: () => true,
    validateOwner: async owner => { calls.push(['validate', owner]); },
    savePaper: async args => { calls.push(['save', args]); return receipt; },
    ...overrides,
  };
  return { calls, options, entities };
}

test('confirmed handoff uses the canonical saver once with exact owner and paper, then revalidates the session', async () => {
  const { calls, options, entities } = fixture();
  assert.equal(await confirmDiscoveryLibrarySave(options), receipt.id);
  assert.deepEqual(calls, [['validate', 'owner-a'], ['save', { entities, paper, expectedOwnerId: 'owner-a' }], ['validate', 'owner-a']]);
});

test('missing owner, identity or stale scope prevents persistence', async () => {
  for (const overrides of [{ ownerId: '' }, { paper: { title: 'No identifier' } }, { isCurrent: () => false }]) {
    const { calls, options } = fixture(overrides);
    await assert.rejects(confirmDiscoveryLibrarySave(options));
    assert.deepEqual(calls, []);
  }
});

test('wrong owner, missing id and unrelated receipt cannot become success', async () => {
  for (const record of [{ ...receipt, user_id: 'owner-b' }, { ...receipt, id: '' }, { ...receipt, source_id: 'other' }]) {
    const { options } = fixture({ savePaper: async () => record });
    await assert.rejects(confirmDiscoveryLibrarySave(options), /could not be verified/);
  }
});

test('legacy DOI identity may match a canonical paper without changing its existing record', async () => {
  const { options } = fixture({
    paper: { ...paper, doi: '10.1234/fixture' },
    savePaper: async () => ({ ...receipt, doi: 'https://doi.org/10.1234/fixture' }),
  });
  assert.equal(await confirmDiscoveryLibrarySave(options), receipt.id);
});

test('session switch or navigation during a write suppresses the confirmation', async () => {
  let active = true;
  const { options } = fixture({ isCurrent: () => active, savePaper: async () => { active = false; return receipt; } });
  await assert.rejects(confirmDiscoveryLibrarySave(options), /account changed/);
  let checks = 0;
  const other = fixture({ validateOwner: async () => { if (++checks === 2) throw new Error('session changed'); } });
  await assert.rejects(confirmDiscoveryLibrarySave(other.options), /session changed/);
});

test('transport failure cannot become a success receipt', async () => {
  const { options } = fixture({ savePaper: async () => { throw new Error('offline'); } });
  await assert.rejects(confirmDiscoveryLibrarySave(options), /offline/);
});

test('receipt must identify a real-shaped saved-record UUID, not a provider ID or unsafe path', async () => {
  for (const id of ['saved-1', 'provider:paper', '../login', ' ' + receipt.id, receipt.id + ' ', [receipt.id]]) {
    const { options } = fixture({ savePaper: async () => ({ ...receipt, id }) });
    await assert.rejects(confirmDiscoveryLibrarySave(options), /could not be verified/);
  }
});

test('matching source_id must not hide a contradictory reported DOI', async () => {
  const requested = { ...paper, doi: '10.1234/fixture' };
  const saved = { ...receipt, source_id: 'doi:10.1234/fixture' };
  for (const doi of ['10.1234/other', 'invalid DOI']) {
    const { options } = fixture({ paper: requested, savePaper: async () => ({ ...saved, doi }) });
    await assert.rejects(confirmDiscoveryLibrarySave(options), /could not be verified/);
  }
  for (const doi of ['', null, 'https://doi.org/10.1234/fixture']) {
    const { options } = fixture({ paper: requested, savePaper: async () => ({ ...saved, doi }) });
    assert.equal(await confirmDiscoveryLibrarySave(options), receipt.id);
  }
});

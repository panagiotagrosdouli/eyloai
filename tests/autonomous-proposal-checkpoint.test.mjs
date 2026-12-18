import test from 'node:test';
import assert from 'node:assert/strict';
import { persistAutonomousProposalCheckpoint } from '../src/lib/autonomous-proposal-checkpoint.mjs';

const run = { project_id: 'project-a', run_id: 'run-1', stage: 'draft', status: 'running', updated_at: '2026-11-26T12:00:00.000Z' };
const oldVersion = '2026-11-26T11:00:00.000Z';
const newVersion = '2026-11-26T11:30:00.000Z';
const proposal = { edited_sections: [{ section_id: 'background', claims: [{ text: 'Researcher edit' }] }], section_notes: { background: 'Keep this' } };
const artifact = current => ({ ...current, autonomous_run: run, generation_context: { source_count: 2 } });

test('proposal checkpoint merges onto latest version without overwriting concurrent researcher edits', async () => {
  const initial = { id: 'project-a', updated_date: oldVersion, research_proposal: { edited_sections: [{ text: 'old' }] } };
  const latest = { id: 'project-a', updated_date: newVersion, research_proposal: proposal };
  let writes = 0;
  const saved = { id: 'project-a', updated_date: run.updated_at, research_proposal: artifact(proposal) };
  const result = await persistAutonomousProposalCheckpoint({
    entities: { Project: {
      updateIfUnchanged: async (id, patch, version, expectedOwnerId) => {
        assert.equal(id, 'project-a');
        assert.equal(expectedOwnerId, 'owner-a');
        writes += 1;
        if (writes === 1) throw Object.assign(new Error('concurrent change'), { code: 'ENTITY_CONFLICT' });
        assert.equal(version, newVersion);
        assert.equal(patch.research_proposal.edited_sections[0].claims[0].text, 'Researcher edit');
        assert.equal(patch.research_proposal.section_notes.background, 'Keep this');
        return saved;
      },
      get: async (id, expectedOwnerId) => {
        assert.equal(id, 'project-a'); assert.equal(expectedOwnerId, 'owner-a'); return latest;
      },
    } },
    project: initial, run, ownerId: 'owner-a', getSession: async id => ({ user: { id } }), createArtifact: artifact,
  });
  assert.equal(writes, 2);
  assert.equal(result.research_proposal.autonomous_run.run_id, run.run_id);
});

test('a changed account cannot checkpoint a project', async () => {
  let writes = 0;
  await assert.rejects(persistAutonomousProposalCheckpoint({
    entities: { Project: { updateIfUnchanged: async () => { writes += 1; } } },
    project: { id: 'project-a', updated_date: oldVersion, research_proposal: {} }, run,
    ownerId: 'owner-a', getSession: async () => ({ user: { id: 'owner-b' } }), createArtifact: artifact,
  }), { code: 'ACCOUNT_CHANGED' });
  assert.equal(writes, 0);
});

test('missing or mismatched checkpoint receipts are rejected', async () => {
  await assert.rejects(persistAutonomousProposalCheckpoint({
    entities: { Project: { updateIfUnchanged: async () => ({ id: 'project-a', research_proposal: {} }) } },
    project: { id: 'project-a', updated_date: oldVersion, research_proposal: {} }, run,
    ownerId: 'owner-a', getSession: async id => ({ user: { id } }), createArtifact: artifact,
  }), { code: 'CHECKPOINT_UNVERIFIED' });
});

const initialProject = { id: 'project-a', updated_date: oldVersion, research_proposal: proposal };
const validReceipt = () => ({ id: 'project-a', updated_date: run.updated_at, research_proposal: artifact(proposal) });
const checkpoint = overrides => persistAutonomousProposalCheckpoint({
  project: initialProject, run, ownerId: 'owner-a', getSession: async id => ({ user: { id } }), createArtifact: artifact,
  ...overrides,
});

test('owner changes after dispatch withhold the receipt and never retry a potentially committed write', async () => {
  let activeOwner = 'owner-a', writes = 0, reloads = 0;
  await assert.rejects(checkpoint({
    getSession: async () => ({ user: { id: activeOwner } }),
    entities: { Project: {
      updateIfUnchanged: async (_id, _patch, _version, owner) => {
        assert.equal(owner, 'owner-a'); writes++; activeOwner = 'owner-b'; return validReceipt();
      },
      get: async () => { reloads++; return initialProject; },
    } },
  }), { code: 'ACCOUNT_CHANGED' });
  assert.equal(writes, 1); assert.equal(reloads, 0);
});

test('owner changes before a conflict reload stop without reading the next account', async () => {
  let activeOwner = 'owner-a', writes = 0, reloads = 0;
  await assert.rejects(checkpoint({
    getSession: async () => ({ user: { id: activeOwner } }),
    entities: { Project: {
      updateIfUnchanged: async () => { writes++; activeOwner = 'owner-b'; throw Object.assign(new Error('conflict'), { code: 'ENTITY_CONFLICT' }); },
      get: async () => { reloads++; return initialProject; },
    } },
  }), { code: 'ACCOUNT_CHANGED' });
  assert.equal(writes, 1); assert.equal(reloads, 0);
});

test('owner changes while reloading a conflict stop before the second write', async () => {
  let activeOwner = 'owner-a', writes = 0;
  await assert.rejects(checkpoint({
    getSession: async () => ({ user: { id: activeOwner } }),
    entities: { Project: {
      updateIfUnchanged: async () => { writes++; throw Object.assign(new Error('conflict'), { code: 'ENTITY_CONFLICT' }); },
      get: async (id, owner) => { assert.equal(id, 'project-a'); assert.equal(owner, 'owner-a'); activeOwner = 'owner-b'; return initialProject; },
    } },
  }), { code: 'ACCOUNT_CHANGED' });
  assert.equal(writes, 1);
});

test('malformed project versions and checkpoint receipts do not report success', async () => {
  let writes = 0;
  await assert.rejects(checkpoint({
    project: { ...initialProject, updated_date: 'invalid' },
    entities: { Project: { updateIfUnchanged: async () => { writes++; return validReceipt(); } } },
  }), { code: 'PROJECT_RELOAD_FAILED' });
  assert.equal(writes, 0);
  for (const updated_date of [undefined, '', 'not-a-date']) {
    await assert.rejects(checkpoint({ entities: { Project: { updateIfUnchanged: async () => ({ ...validReceipt(), updated_date }) } } }), { code: 'CHECKPOINT_UNVERIFIED' });
  }
});

test('mutation of the dispatched artifact cannot rewrite the intended receipt comparison', async () => {
  await assert.rejects(checkpoint({
    createArtifact: previous => ({ ...previous, autonomous_run: { ...run }, generation_context: { source_count: 2 } }),
    entities: { Project: { updateIfUnchanged: async (_id, patch) => {
      patch.research_proposal.generation_context.source_count = 999;
      return { ...validReceipt(), research_proposal: patch.research_proposal };
    } } },
  }), { code: 'CHECKPOINT_UNVERIFIED' });
});

test('foreign and unbound runs never reach authentication or persistence', async () => {
  let calls = 0;
  const unexpected = async () => { calls++; throw Error('unexpected'); };
  for (const project_id of ['project-b', undefined, null]) {
    await assert.rejects(checkpoint({
      run: { ...run, project_id }, getSession: unexpected, createArtifact: unexpected,
      entities: { Project: { updateIfUnchanged: unexpected, get: unexpected } },
    }), { code: 'PROJECT_CHECKPOINT_MISMATCH' });
  }
  assert.equal(calls, 0);
});

test('artifact builder cannot substitute a checkpoint while retaining its run ID and timestamp', async () => {
  let writes = 0;
  for (const changes of [{ project_id: 'project-b' }, { stage: 'complete' }, { status: 'failed' }]) {
    await assert.rejects(checkpoint({
      createArtifact: previous => ({ ...previous, autonomous_run: { ...run, ...changes } }),
      entities: { Project: { updateIfUnchanged: async () => { writes++; return validReceipt(); } } },
    }), { code: 'CHECKPOINT_UNVERIFIED' });
  }
  assert.equal(writes, 0);
});

test('conflict retry cannot replace a different or advanced checkpoint', async () => {
  const prior = { ...run, stage: 'plan', updated_at: oldVersion };
  for (const changed of [{ ...prior, run_id: 'another-run' }, { ...prior, stage: 'complete', status: 'complete', updated_at: newVersion }, { ...prior, status: 'paused' }, null]) {
    let writes = 0, reloads = 0, builds = 0;
    await assert.rejects(checkpoint({
      project: { ...initialProject, research_proposal: { ...proposal, autonomous_run: prior } },
      createArtifact: current => { builds++; return artifact(current); },
      entities: { Project: {
        updateIfUnchanged: async () => { writes++; throw Object.assign(Error('conflict'), { code: 'ENTITY_CONFLICT' }); },
        get: async () => { reloads++; return { ...initialProject, updated_date: newVersion, research_proposal: { ...proposal, autonomous_run: changed } }; },
      } },
    }), { code: 'ENTITY_CONFLICT' });
    assert.equal(writes, 1); assert.equal(reloads, 1); assert.equal(builds, 1);
  }
});
test('a checkpoint created concurrently prevents a retry from overwriting it', async () => {
  let writes = 0;
  await assert.rejects(checkpoint({ entities: { Project: {
    updateIfUnchanged: async () => { writes++; throw Object.assign(Error('conflict'), { code: 'ENTITY_CONFLICT' }); },
    get: async () => ({ ...initialProject, updated_date: newVersion, research_proposal: { ...proposal, autonomous_run: { ...run, run_id: 'other' } } }),
  } } }), { code: 'ENTITY_CONFLICT' });
  assert.equal(writes, 1);
});
test('an unchanged checkpoint permits retry over unrelated edits', async () => {
  const prior = { ...run, stage: 'plan', updated_at: oldVersion };
  let writes = 0;
  const result = await checkpoint({
    project: { ...initialProject, research_proposal: { ...proposal, autonomous_run: prior } },
    entities: { Project: {
      updateIfUnchanged: async (_id, patch, version) => {
        writes++;
        if (writes === 1) throw Object.assign(Error('conflict'), { code: 'ENTITY_CONFLICT' });
        assert.equal(version, newVersion);
        assert.equal(patch.research_proposal.section_notes.background, 'Updated by researcher');
        return { id: 'project-a', updated_date: run.updated_at, research_proposal: patch.research_proposal };
      },
      get: async () => ({ ...initialProject, updated_date: newVersion, research_proposal: { ...proposal, autonomous_run: structuredClone(prior), section_notes: { background: 'Updated by researcher' } } }),
    } },
  });
  assert.equal(writes, 2);
  assert.deepEqual(result.research_proposal.autonomous_run, run);
});

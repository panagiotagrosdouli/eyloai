import test from 'node:test';
import assert from 'node:assert/strict';
import { persistGrantProposalArtifact } from '../src/lib/grant-proposal-persistence.mjs';

const project = { id: 'p1', updated_date: '2026-12-17T10:00:00.000Z' };
const artifact = { updated_at: '2026-12-17T10:01:00.000Z', draft: { sections: ['Researcher draft'] }, researcher_review: { approved: true, draft_revision: 'reviewed', scope: 'grant-export' } };
const receipt = patch => ({ id: project.id, updated_date: '2026-12-17T10:02:00.000Z', grant_proposal: structuredClone(patch.grant_proposal) });
function input(overrides = {}) {
  return { project, expectedProjectId: 'p1', ownerId: 'owner-a', artifact, getSession: async id => ({ user: { id } }), entities: { Project: { updateIfUnchanged: async (id, patch, version, owner) => {
    assert.equal(id, project.id); assert.equal(version, project.updated_date); assert.equal(owner, 'owner-a');
    return receipt(patch);
  } } }, ...overrides };
}
test('manual draft and review save require full matching artifact and owner-scoped write', async () => {
  const saved = await persistGrantProposalArtifact(input());
  assert.deepEqual(saved.grant_proposal, artifact);
  const changed = input({ entities: { Project: { updateIfUnchanged: async (_id, patch) => {
    const saved = receipt(patch); saved.grant_proposal.draft.sections = ['wrong']; return saved;
  } } } });
  await assert.rejects(persistGrantProposalArtifact(changed), { code: 'CHECKPOINT_UNVERIFIED' });
});
test('wrong project and changed owner are rejected before writes', async () => {
  let writes = 0;
  const entities = { Project: { updateIfUnchanged: async () => { writes++; } } };
  await assert.rejects(persistGrantProposalArtifact(input({ expectedProjectId: 'p2', entities })), { code: 'GRANT_ARTIFACT_INVALID' });
  await assert.rejects(persistGrantProposalArtifact(input({ getSession: async () => ({ user: { id: 'owner-b' } }), entities })), { code: 'ACCOUNT_CHANGED' });
  assert.equal(writes, 0);
});
test('account switch after dispatch withholds receipt without retry', async () => {
  let owner = 'owner-a', writes = 0;
  await assert.rejects(persistGrantProposalArtifact(input({
    getSession: async () => ({ user: { id: owner } }),
    entities: { Project: { updateIfUnchanged: async (_id, patch) => { writes++; owner = 'owner-b'; return receipt(patch); } } },
  })), { code: 'ACCOUNT_CHANGED' });
  assert.equal(writes, 1);
});
test('conflicts and partial receipts are never retried or accepted', async () => {
  let writes = 0;
  await assert.rejects(persistGrantProposalArtifact(input({ entities: { Project: { updateIfUnchanged: async () => {
    writes++; throw Object.assign(Error('conflict'), { code: 'ENTITY_CONFLICT' });
  } } } })), { code: 'ENTITY_CONFLICT' });
  assert.equal(writes, 1);
  await assert.rejects(persistGrantProposalArtifact(input({ entities: { Project: { updateIfUnchanged: async () => ({ id: 'p1', updated_date: artifact.updated_at, grant_proposal: { updated_at: artifact.updated_at, researcher_review: artifact.researcher_review } }) } } })), { code: 'CHECKPOINT_UNVERIFIED' });
});

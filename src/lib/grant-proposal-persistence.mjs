import { stableProposalStringify } from './research-proposal-studio.mjs';

const fail = (code, message) => Object.assign(new Error(message), { code });
const validVersion = value => typeof value === 'string' && Number.isFinite(Date.parse(value));

// Manual draft saves and export approval must carry the same account and
// exact artifact receipt guarantees as autonomous checkpoints. No retry.
export async function persistGrantProposalArtifact({ entities, project, expectedProjectId, ownerId, artifact, getSession }) {
  if (typeof expectedProjectId !== 'string' || !expectedProjectId.trim()
    || project?.id !== expectedProjectId || !validVersion(project.updated_date)
    || typeof ownerId !== 'string' || !ownerId.trim()
    || !artifact || typeof artifact !== 'object' || Array.isArray(artifact)
    || !validVersion(artifact.updated_at) || typeof getSession !== 'function'
    || typeof entities?.Project?.updateIfUnchanged !== 'function') {
    throw fail('GRANT_ARTIFACT_INVALID', 'A verified project, account and grant draft are required.');
  }
  const version = project.updated_date;
  const payload = structuredClone(artifact);
  const expected = stableProposalStringify(payload);
  const assertOwner = async () => {
    const session = await getSession(ownerId);
    if (session?.user?.id !== ownerId) throw fail('ACCOUNT_CHANGED', 'The signed-in account changed.');
  };
  await assertOwner();
  const saved = await entities.Project.updateIfUnchanged(expectedProjectId, { grant_proposal: payload }, version, ownerId);
  if (saved?.id !== expectedProjectId || !validVersion(saved.updated_date)
    || stableProposalStringify(saved.grant_proposal) !== expected) {
    throw fail('CHECKPOINT_UNVERIFIED', 'The grant draft could not be verified as saved.');
  }
  await assertOwner();
  return saved;
}

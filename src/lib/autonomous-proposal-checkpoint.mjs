import { stableProposalStringify } from './research-proposal-studio.mjs';

const checkpointError = (code, message) => Object.assign(new Error(message), { code });
const validVersion = value => typeof value === 'string' && Number.isFinite(Date.parse(value));

/** Persist only the proposal checkpoint over the latest owner-visible artifact. */
export async function persistAutonomousProposalCheckpoint({ entities, project, run, ownerId, getSession, createArtifact, artifactKey = 'research_proposal', runKey = 'autonomous_run', maxConflicts = 2 }) {
  if (!entities?.Project || typeof project?.id !== 'string' || !project.id.trim() ||
      typeof ownerId !== 'string' || !ownerId.trim() || typeof run?.run_id !== 'string' || !run.run_id.trim() ||
      !validVersion(run.updated_at) || typeof getSession !== 'function' || typeof createArtifact !== 'function' ||
      !Number.isSafeInteger(maxConflicts) || maxConflicts < 0 || maxConflicts > 2) {
    throw new Error('A verified project, account and proposal checkpoint are required.');
  }
  const projectId = project.id;
  if (run.project_id !== projectId) {
    throw checkpointError('PROJECT_CHECKPOINT_MISMATCH', 'The proposal checkpoint belongs to a different or unverified project. No changes were saved.');
  }
  const expectedRun = stableProposalStringify(run);
  const assertOwner = async () => {
    const session = await getSession(ownerId);
    if (session?.user?.id !== ownerId) throw checkpointError('ACCOUNT_CHANGED', 'The signed-in account changed during proposal generation.');
  };
  const requireProject = current => {
    if (current?.id !== projectId || !validVersion(current?.updated_date)) {
      throw checkpointError('PROJECT_RELOAD_FAILED', 'The project identity or version could not be verified. Reload before continuing.');
    }
  };
  // A retry may merge unrelated edits, but must never replace a checkpoint
  // that another session changed while this write was in flight.
  const initialCheckpoint = stableProposalStringify(project[artifactKey]?.[runKey] ?? null);
  let current = project;
  for (let attempt = 0; attempt <= maxConflicts; attempt += 1) {
    requireProject(current);
    await assertOwner();
    const previous = current[artifactKey] && typeof current[artifactKey] === 'object' ? current[artifactKey] : {};
    if (attempt > 0 && stableProposalStringify(previous[runKey] ?? null) !== initialCheckpoint) {
      throw checkpointError('ENTITY_CONFLICT', 'Another session changed the proposal checkpoint. Reload before continuing.');
    }
    const artifact = createArtifact(previous);
    // Capture the intended payload before awaiting the write, so later
    // mutation cannot change the comparison used for the receipt.
    const expectedArtifact = stableProposalStringify(artifact);
    if (!artifact || stableProposalStringify(artifact[runKey]) !== expectedRun) {
      throw checkpointError('CHECKPOINT_UNVERIFIED', 'The intended proposal checkpoint is invalid.');
    }
    await assertOwner();
    let saved;
    try {
      // The repository binds its conditional update to this exact account.
      saved = await entities.Project.updateIfUnchanged(projectId, { [artifactKey]: artifact }, current.updated_date, ownerId);
    } catch (failure) {
      if (failure?.code !== 'ENTITY_CONFLICT' || attempt === maxConflicts) throw failure;
      // Only an explicit version conflict may trigger a reload and retry.
      await assertOwner();
      current = await entities.Project.get(projectId, ownerId);
      requireProject(current);
      await assertOwner();
      continue;
    }
    if (saved?.id !== projectId || !validVersion(saved?.updated_date)
      || saved?.[artifactKey]?.[runKey]?.run_id !== run.run_id
      || saved[artifactKey][runKey].updated_at !== run.updated_at
      || stableProposalStringify(saved[artifactKey]) !== expectedArtifact) {
      throw checkpointError('CHECKPOINT_UNVERIFIED', 'The proposal checkpoint could not be verified as saved. Reload before retrying.');
    }
    // A write may have committed; never re-dispatch it if the account changed
    // while awaiting its receipt, or return its private contents to a new session.
    await assertOwner();
    return saved;
  }
  throw checkpointError('ENTITY_CONFLICT', 'The project changed repeatedly while saving a proposal checkpoint.');
}

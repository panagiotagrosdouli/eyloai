// Human-reviewed status updates for project-linked candidate research questions.
// The owner-scoped Project repository performs the real RLS-protected write.
export const GAP_REVIEW_STATUSES = Object.freeze([
  'candidate_needs_human_review',
  'needs_more_evidence',
  'selected_for_followup',
  'rejected_after_review',
]);

const clean = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
function assertProject(project, projectId, ownerId) {
  if (!project || project.id !== projectId || project.user_id !== ownerId) throw new Error('Authorized project was not found.');
  if (!Array.isArray(project.gap_candidates)) throw new Error('No saved research candidates were found.');
}
function assertCandidate(list, index, expected) {
  if (!Number.isInteger(index) || index < 0 || index >= list.length) throw new Error('Saved candidate no longer exists.');
  const entry = list[index];
  if (!entry || entry.question !== expected?.question || entry.recorded_at !== expected?.recorded_at) {
    throw new Error('Candidate changed since it was shown. Reload before editing.');
  }
  return entry;
}
function requireOwner(ownerId) {
  if (typeof ownerId !== 'string' || !ownerId.trim()) throw new Error('An initiating project owner is required.');
}
// JSONB may reorder object keys, but must not change candidate or evidence values.
function sameJson(left, right) {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every(key => Object.hasOwn(right, key) && sameJson(left[key], right[key]));
}
function verifyReceipt(saved, projectId, ownerId, candidates) {
  if (saved?.id !== projectId || saved.user_id !== ownerId || !Number.isFinite(Date.parse(saved.updated_date))
    || !sameJson(saved.gap_candidates, candidates)) {
    throw new Error('Research decision save could not be confirmed. Reload before retrying.');
  }
  return saved;
}
export async function reviewSavedGapCandidate({ entities, projectId, ownerId, index, expected, status, note, reviewedAt }) {
  requireOwner(ownerId);
  if (!GAP_REVIEW_STATUSES.includes(status)) throw new Error('Unsupported review decision.');
  const reviewNote = clean(note, 2000);
  if (status !== 'candidate_needs_human_review' && !reviewNote) {
    throw new Error('Document the reasoning for this research decision.');
  }
  if (typeof reviewedAt !== 'string' || !Number.isFinite(Date.parse(reviewedAt))) throw new Error('Review timestamp missing.');
  const project = await entities.Project.get(projectId, ownerId);
  assertProject(project, projectId, ownerId);
  const current = assertCandidate(project.gap_candidates, index, expected);
  const candidates = [...project.gap_candidates];
  candidates[index] = {
    ...current,
    review_status: status,
    reviewer_note: reviewNote,
    reviewed_at: reviewedAt,
  };
  const saved = await entities.Project.updateIfUnchanged(projectId, { gap_candidates: candidates }, project.updated_date, ownerId);
  return verifyReceipt(saved, projectId, ownerId, candidates);
}
export async function removeSavedGapCandidate({ entities, projectId, ownerId, index, expected }) {
  requireOwner(ownerId);
  const project = await entities.Project.get(projectId, ownerId);
  assertProject(project, projectId, ownerId);
  assertCandidate(project.gap_candidates, index, expected);
  const candidates = project.gap_candidates.filter((_, i) => i !== index);
  const saved = await entities.Project.updateIfUnchanged(projectId, { gap_candidates: candidates }, project.updated_date, ownerId);
  return verifyReceipt(saved, projectId, ownerId, candidates);
}

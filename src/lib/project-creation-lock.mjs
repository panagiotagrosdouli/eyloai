/** Claim a synchronous in-flight lock before starting project creation. */
export function claimProjectCreation(lock) {
  if (!lock || typeof lock !== 'object' || !('current' in lock)) {
    throw new TypeError('Project creation requires a mutable lock.');
  }
  if (lock.current) return false;
  lock.current = true;
  return true;
}

const PROJECT_OPERATION_PREFIX = 'eylo.discovery-project-operation.v1:';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function operationKey(ownerId, query) {
  if (typeof ownerId !== 'string' || !ownerId.trim()) throw new TypeError('An owner is required for a project operation.');
  return PROJECT_OPERATION_PREFIX + encodeURIComponent(ownerId) + ':' + encodeURIComponent(String(query || ''));
}

/** Reuse the pending owner/query operation ID after a reload or lost response. */
export function getProjectCreationOperationId(ownerId, query, storage, createId = () => globalThis.crypto?.randomUUID?.()) {
  const key = operationKey(ownerId, query);
  try {
    const pending = storage?.getItem(key);
    if (UUID.test(String(pending || ''))) return pending;
  } catch {
    // Storage can be disabled. The backend still receives an ID for this attempt.
  }
  const id = createId();
  if (!UUID.test(String(id || ''))) throw new TypeError('A cryptographic UUID is required for project creation.');
  try {
    storage?.setItem(key, id);
  } catch {
    // Storage denial only removes reload recovery; it does not weaken owner checks.
  }
  return id;
}

export function clearProjectCreationOperationId(ownerId, query, storage) {
  try {
    storage?.removeItem(operationKey(ownerId, query));
  } catch {
    // Storage is best-effort; the exact project ID remains owner-scoped in the database.
  }
}

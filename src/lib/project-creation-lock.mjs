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

async function operationKey(ownerId, query, cryptoProvider = globalThis.crypto) {
  if (typeof ownerId !== 'string' || !ownerId.trim()) throw new TypeError('An owner is required for a project operation.');
  const subtle = cryptoProvider?.subtle;
  if (!subtle?.digest || typeof globalThis.TextEncoder !== 'function') return null;
  const bytes = new TextEncoder().encode(String(query || ''));
  const digest = new Uint8Array(await subtle.digest('SHA-256', bytes));
  const queryHash = Array.from(digest, value => value.toString(16).padStart(2, '0')).join('');
  return PROJECT_OPERATION_PREFIX + encodeURIComponent(ownerId) + ':' + queryHash;
}

/** Reuse the pending owner/query operation ID after a reload or browser-session restart. */
export async function getProjectCreationOperationId(
  ownerId,
  query,
  storage,
  createId = () => globalThis.crypto?.randomUUID?.(),
  cryptoProvider = globalThis.crypto,
  lockManager = globalThis.navigator?.locks,
) {
  const key = await operationKey(ownerId, query, cryptoProvider);
  const getOrCreate = () => {
    if (key) {
      try {
        const pending = storage?.getItem(key);
        if (UUID.test(String(pending || ''))) return pending;
      } catch {
        // Storage can be disabled. The backend still receives an ID for this attempt.
      }
    }
    const id = createId();
    if (!UUID.test(String(id || ''))) throw new TypeError('A cryptographic UUID is required for project creation.');
    if (key) {
      try {
        storage?.setItem(key, id);
      } catch {
        // Storage denial only removes cross-session recovery; owner checks remain enforced.
      }
    }
    return id;
  };

  if (key && typeof lockManager?.request === 'function') {
    // Serialize the read/create/write sequence across same-origin tabs when Web Locks are available.
    return lockManager.request(key, getOrCreate);
  }
  return getOrCreate();
}

export async function clearProjectCreationOperationId(
  ownerId,
  query,
  storage,
  expectedOperationId,
  cryptoProvider = globalThis.crypto,
  lockManager = globalThis.navigator?.locks,
) {
  if (!UUID.test(String(expectedOperationId || ''))) return;
  const key = await operationKey(ownerId, query, cryptoProvider);
  if (!key) return;
  const clearIfCurrent = () => {
    try {
      // A delayed completion must not erase a newer pending project operation.
      if (storage?.getItem(key) === expectedOperationId) storage.removeItem(key);
    } catch {
      // Storage is best-effort; the exact project ID remains owner-scoped in the database.
    }
  };
  if (typeof lockManager?.request === 'function') return lockManager.request(key, clearIfCurrent);
  return clearIfCurrent();
}

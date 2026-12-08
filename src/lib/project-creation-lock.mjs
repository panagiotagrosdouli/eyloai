/** Claim a synchronous in-flight lock before starting project creation. */
export function claimProjectCreation(lock) {
  if (!lock || typeof lock !== 'object' || !('current' in lock)) {
    throw new TypeError('Project creation requires a mutable lock.');
  }
  if (lock.current) return false;
  lock.current = true;
  return true;
}

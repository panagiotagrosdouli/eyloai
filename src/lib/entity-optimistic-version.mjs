/**
 * Owner-scoped optimistic writes must use the exact previously loaded
 * updated_date. Database update triggers advance the version on each write.
 * No response (zero rows matched) means stale state, not success.
 */
export function requireEntityVersion(version) {
  if (typeof version !== 'string' || !version.trim() || !Number.isFinite(Date.parse(version))) {
    throw Object.assign(new Error('Refresh this project before modifying its evidence.'), {
      code: 'ENTITY_VERSION_REQUIRED',
    });
  }
  return version;
}

/** @param {any} result @param {{entityId?: string, ownerId?: string}} [expected] */
export function requireVersionedWriteResult(result, expected = {}) {
  if (result?.error) throw result.error;
  if (!result?.data || typeof result.data !== 'object' || Array.isArray(result.data) || typeof result.data.id !== 'string' || !result.data.id) {
    throw Object.assign(new Error('This project changed in another tab. Reload before saving.'), {
      code: 'ENTITY_CONFLICT',
    });
  }
  if (expected.ownerId !== undefined && result.data.user_id !== expected.ownerId) {
    throw Object.assign(new Error('The saved record owner could not be verified. Reload before retrying.'), { code: 'ENTITY_OWNER_MISMATCH' });
  }
  if (expected.entityId !== undefined && (result.data.id !== expected.entityId
      || typeof result.data.updated_date !== 'string' || !Number.isFinite(Date.parse(result.data.updated_date)))) {
    throw Object.assign(new Error('The save receipt could not be verified. Reload before retrying.'), { code: 'ENTITY_CONFLICT' });
  }
  return result.data;
}

/** Reject a stale or unexpected record before preparing a conditional write.
 * Preserve the database timestamp exactly, including sub-millisecond precision. */
export function assertVersionedWriteBase(existing, entityId, expectedVersion) {
  requireEntityVersion(expectedVersion);
  if (typeof entityId !== 'string' || !entityId || existing?.id !== entityId
      || existing.updated_date !== expectedVersion) {
    throw Object.assign(new Error('The saved record changed. Reload before saving.'), { code: 'ENTITY_CONFLICT' });
  }
}

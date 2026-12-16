// A service-role query predicate is not a trusted response receipt.
const RUN_STATES = ['running', 'completed', 'failed', 'partial', 'cancelled', 'needs_review'];

/**
 * Distinguish a confirmed absence (null) from malformed or mismatched storage
 * evidence (throw). Only the exact authenticated owner/run may advance recovery.
 * @param {any[]} rows
 * @param {string} ownerId
 * @param {string} runId
 * @param {string[]} [expectedStatuses]
 * @param {string} [expectedErrorCode]
 */
export function verifiedOwnedRunReceipt(rows, ownerId, runId, expectedStatuses = RUN_STATES, expectedErrorCode) {
  if (!Array.isArray(rows) || rows.length > 1) throw new Error('Unverified agent run receipt.');
  if (rows.length === 0) return null;
  const row = rows[0];
  if (!row || typeof row !== 'object' || Array.isArray(row)
    || !['id', 'user_id', 'status'].every(key => Object.hasOwn(row, key))
    || row.id !== runId || row.user_id !== ownerId || !RUN_STATES.includes(row.status)
    || !expectedStatuses.includes(row.status)
    || (expectedErrorCode !== undefined && (!Object.hasOwn(row, 'error_code') || row.error_code !== expectedErrorCode))) {
    throw new Error('Unverified agent run receipt.');
  }
  return row;
}

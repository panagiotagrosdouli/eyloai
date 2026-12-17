/**
 * EYRA conversation persistence is an optional, staged-only contract.
 * Missing schema can degrade the Memory source list; authorization, network,
 * quota and malformed-response failures must never become silent empty results.
 */
const MISSING_RELATION_CODES = new Set(['PGRST205', '42P01']);
const identifier = value => typeof value === 'string' && Boolean(value.trim()) && value === value.trim();

/** Validate a bounded, owner-scoped collection before exposing private source text. */
export function verifyMemorySourceRecords(rows, ownerId) {
  if (!identifier(ownerId) || !Array.isArray(rows) || rows.length > 1000) {
    throw new Error('Memory source collection is invalid.');
  }
  const seen = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || row.user_id !== ownerId) throw new Error('Source ownership mismatch.');
    if (!identifier(row.id) || seen.has(row.id)) {
      throw new Error('Memory source identity is invalid or ambiguous.');
    }
    seen.add(row.id);
  }
  return rows;
}

export function readOptionalEyraMessages(result, ownerId) {
  if (!identifier(ownerId)) throw new Error('Source ownership mismatch.');
  if (result?.error) {
    if (MISSING_RELATION_CODES.has(result.error.code) && result.data == null) {
      return { records: [], historyAvailable: false };
    }
    throw result.error;
  }
  if (!Array.isArray(result?.data)) {
    throw new Error('EYRA message service returned an invalid response.');
  }
  if (!ownerId || result.data.some(row => row?.user_id !== ownerId)) {
    throw new Error('Source ownership mismatch.');
  }
  return { records: verifyMemorySourceRecords(result.data, ownerId), historyAvailable: true };
}

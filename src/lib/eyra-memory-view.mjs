// Validate the bounded owner-scoped memory view and explicit consent receipt.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const MEMORY_LIST_LIMIT = 50;
export const MEMORY_CATEGORIES = ['preference', 'interest', 'goal', 'project_context', 'other'];
const record = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const validDate = value => typeof value === 'string' && Number.isFinite(Date.parse(value));

export function verifyMemoryView(preference, rows, owner) {
  if (!owner || (preference !== null && (!record(preference) || preference.user_id !== owner
      || typeof preference.long_term_memory_enabled !== 'boolean'))) {
    throw new Error('Memory settings could not be verified.');
  }
  if (!Array.isArray(rows) || rows.length > MEMORY_LIST_LIMIT
      || rows.some(row => !record(row) || row.user_id !== owner || typeof row.id !== 'string' || !UUID.test(row.id)
        || !MEMORY_CATEGORIES.includes(row.category) || row.provenance !== 'user_asserted'
        || typeof row.content !== 'string' || !row.content.trim() || Array.from(row.content).length > 2000
        || !validDate(row.created_date) || !validDate(row.expires_at))
      || new Set(rows.map(row => row.id)).size !== rows.length) {
    throw new Error('Saved memory records could not be verified.');
  }
  return { enabled: preference?.long_term_memory_enabled === true, rows };
}

export function verifyMemoryConsent(data, owner, enabled) {
  const receipt = Array.isArray(data) && data.length === 1 ? data[0] : data;
  if (!owner || typeof enabled !== 'boolean' || !record(receipt) || receipt.user_id !== owner
      || receipt.long_term_memory_enabled !== enabled) {
    throw new Error('Consent change was not confirmed.');
  }
  return receipt;
}

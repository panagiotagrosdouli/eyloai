const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Validate the canonical database envelope, never ownership claimed in JSON data.
export function verifyApprovedWriteRow(rows, ownerId, intended) {
  const row = Array.isArray(rows) && rows.length === 1 ? rows[0] : null;
  if (typeof ownerId !== 'string' || !UUID.test(ownerId) || !row
    || typeof row.id !== 'string' || !UUID.test(row.id) || row.user_id !== ownerId
    || !row.data || typeof row.data !== 'object' || Array.isArray(row.data)
    || !intended || typeof intended !== 'object' || Array.isArray(intended) || !Object.keys(intended).length
    || Object.entries(intended).some(([key,value]) => !Object.hasOwn(row.data,key) || row.data[key] !== value)) {
    throw new Error('Approved write receipt could not be verified. Inspect the workspace before retrying.');
  }
  return row;
}

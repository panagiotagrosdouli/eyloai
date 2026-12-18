const RESERVED_FIELDS = new Set([
  'id', 'user_id', 'created_at', 'updated_at', 'created_date', 'updated_date', 'data',
  'version',
]);

// Business columns retained by the pre-JSONB schema may store arrays as text.
// Prefer canonical JSON values for those fields, never for row identity/version.
const LEGACY_BUSINESS_FIELDS = new Set([
  'title','name','email','full_name','organization','country','research_interests','skills',
  'career_goal','startup_interest','bio','user_type','goal','description','milestones',
  'tasks','notes','status','eyra_analysis','twin_report','eyra_notes','project_id',
  'project_title','call_type','date','time','duration_minutes','participants','agenda',
  'meeting_link','eyra_prep','transcription','authors','summary','year','source','url',
  'institution','research_areas','works_count','citation_count','profile_url','type',
  'query','results_summary',
]);

/** Convert the application's JSONB-backed entity rows into their legacy shape. */
export function rowToEntity(row) {
  if (!row) return null;
  const {
    id, user_id: ownerId, created_at: createdAt, updated_at: updatedAt,
    created_date: createdDate, updated_date: updatedDate, data, ...columns
  } = row;

  if (data && typeof data === 'object' && !Array.isArray(data)) {
    for (const key of LEGACY_BUSINESS_FIELDS) if (Object.hasOwn(data, key)) delete columns[key];
  }
  const entity = {
    ...(data && typeof data === 'object' && !Array.isArray(data) ? splitPayload(data).data : {}),
    ...columns,
    id,
    created_date: createdDate || createdAt || '',
    updated_date: updatedDate || updatedAt || createdDate || createdAt || '',
  };
  // Receipts need the canonical owner, while exports and object spreads must omit it.
  if (typeof ownerId === 'string' && ownerId.trim()) {
    Object.defineProperty(entity, 'user_id', { value: ownerId, enumerable: false });
  }
  return entity;
}

/** All entity fields belong in `data`; only database metadata uses columns. */
export function splitPayload(payload = {}) {
  const data = Object.fromEntries(
    Object.entries(payload || {}).filter(([field, value]) => (
      value !== undefined && !RESERVED_FIELDS.has(field)
    )),
  );
  return { data };
}

/** Supabase `.contains()` maps to JSONB containment on the generic entity data column. */
export function applyEntityFilters(query, filters = {}) {
  return Object.keys(filters).length ? query.contains('data', filters) : query;
}

/** Compare the stored JSONB document with the actual JSON wire payload.
 * Object property order is not preserved by Postgres JSONB. Array order and
 * the distinction between absent and null values must still be preserved.
 */
export function sameStoredEntityPayload(stored, intended) {
  function equal(left, right) {
    if (left === right) return true;
    if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') return false;
    if (Array.isArray(left) || Array.isArray(right)) {
      return Array.isArray(left) && Array.isArray(right) && left.length === right.length
        && left.every((item, index) => equal(item, right[index]));
    }
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length
      && keys.every(key => Object.hasOwn(right, key) && equal(left[key], right[key]));
  }
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)
    || !intended || typeof intended !== 'object' || Array.isArray(intended)) return false;
  try {
    return equal(stored, JSON.parse(JSON.stringify(intended)));
  } catch {
    return false;
  }
}

/** A response is not a successful create until its owner and identity match.
 * Stable IDs can be recovered only for the exact originally requested row.
 */
export function requireCreatedEntityRow(row, ownerId, stableId = null) {
  if (typeof ownerId !== 'string' || !ownerId.trim() || !row || Array.isArray(row)
    || row.user_id !== ownerId || typeof row.id !== 'string' || !row.id.trim()
    || (stableId !== null && row.id !== stableId)
    || !row.data || typeof row.data !== 'object' || Array.isArray(row.data)) {
    throw Object.assign(new Error('Creation could not be confirmed. Reload your workspace before retrying.'), { code: 'ENTITY_CREATE_UNCONFIRMED' });
  }
  return row;
}

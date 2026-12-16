// A successful empty search must contain an explicit empty provider array.
// Missing, null or malformed results are unavailable, never evidence of no calls.
export function grantsSearchRows(payload) {
  if (payload?.errorcode !== 0) throw new Error('Grants.gov rejected the search');
  if (!Array.isArray(payload?.data?.oppHits)) throw new Error('Malformed Grants.gov search response.');
  return payload.data.oppHits;
}

export function euSearchRows(payload) {
  // Retain the existing recognized response locations, but do not fall back
  // from an explicitly malformed primary field to a different result set.
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Malformed EU portal response.');
  const raw = Object.hasOwn(payload, 'results') ? payload.results
    : payload.data && typeof payload.data === 'object' && Object.hasOwn(payload.data, 'results') ? payload.data.results
      : payload.items;
  if (!Array.isArray(raw)) throw new Error('Malformed EU portal response.');
  return raw;
}

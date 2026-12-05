/**
 * A model-generated [P#], [R#], [I#] or [F#] reference must resolve to a
 * retrieved record. A source chip denotes a citation, not a fabricated source.
 * This checks identifier integrity, not whether an abstract supports a claim.
 */
export function checkEyraCitationIds(answer, sources = []) {
  // Malformed retrieval entries must not crash answer validation. Duplicate
  // identifiers are ambiguous: never attach either record to that citation.
  const records = Array.isArray(sources) ? sources.filter(source =>
    source && typeof source.id === 'string' && /^(?:P|R|I|F)\d+$/.test(source.id)
  ) : [];
  const counts = new Map();
  for (const source of records) counts.set(source.id, (counts.get(source.id) || 0) + 1);
  const allowed = new Set(records.filter(source => counts.get(source.id) === 1).map(source => source.id));
  const citedIds = [...new Set(String(answer || '').match(/\[(?:P|R|I|F)\d+\]/g) || [])].map(id => id.slice(1, -1));
  const invalidIds = citedIds.filter(id => !allowed.has(id));
  return {
    valid: invalidIds.length === 0,
    invalidIds,
    citedIds,
    citedSources: records.filter(source => allowed.has(source.id) && citedIds.includes(source.id)),
  };
}

/** External source navigation never uses javascript:, data:, file: or URL credentials. */
export function isSafeEyraSourceUrl(input) {
  try {
    const url = new URL(String(input || ''));
    return (url.protocol === 'https:' || url.protocol === 'http:')
      && !url.username && !url.password
      && Boolean(url.hostname);
  } catch {
    return false;
  }
}

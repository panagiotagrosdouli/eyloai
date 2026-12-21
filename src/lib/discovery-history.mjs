export function discoveryHistoryFields(topic, results) {
  const profile = results.discovery_profile || {};
  return {
    query: topic,
    level: profile.level || 'researcher',
    goal: profile.goal || 'review',
    recency: profile.recency || 'balanced',
    source_indexes: Array.isArray(results.source_indexes) ? [...results.source_indexes] : [],
    retrieval_status: results.retrieval_status || 'unknown',
    results_summary: `${results.papers?.length || 0} papers, ${results.researchers?.length || 0} researchers`,
  };
}

// Some clients return only identity columns. Reject contradictory metadata
// whenever the server includes it, even for an identical query.
export function matchesDiscoveryHistory(entry, expected) {
  if (typeof entry?.id !== 'string' || !entry.id.trim() || entry.query !== expected.query) return false;
  for (const key of ['level', 'goal', 'recency', 'retrieval_status', 'results_summary', 'saved']) {
    if (Object.hasOwn(entry, key) && entry[key] !== expected[key]) return false;
  }
  return !Object.hasOwn(entry, 'source_indexes') || (Array.isArray(entry.source_indexes)
    && entry.source_indexes.length === expected.source_indexes.length
    && entry.source_indexes.every((source, i) => source === expected.source_indexes[i]));
}

// An automatic history insert belongs to one completed search and initiating owner.
// A rejected or ambiguous receipt is not a reason to issue a second insert.
export async function persistDiscoveryHistory({ ownerId, topic, finalResults, isCurrent, create }) {
  if (!isCurrent()) return { status: 'abandoned' };
  try {
    if (typeof ownerId !== 'string' || !ownerId.trim()) throw new Error('Search owner is required.');
    const payload = { ...discoveryHistoryFields(topic, finalResults), saved: false };
    const entry = await create(payload, ownerId);
    if (!isCurrent()) return { status: 'abandoned' };
    if (entry?.user_id !== ownerId || !matchesDiscoveryHistory(entry, payload)) {
      return { status: 'unconfirmed' };
    }
    return { status: 'confirmed', id: entry.id };
  } catch {
    return { status: isCurrent() ? 'unconfirmed' : 'abandoned' };
  }
}

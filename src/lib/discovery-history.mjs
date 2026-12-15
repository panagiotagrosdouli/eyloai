// An automatic history insert belongs to one completed search and initiating owner.
// A rejected or ambiguous receipt is not a reason to issue a second insert.
export async function persistDiscoveryHistory({ ownerId, topic, finalResults, isCurrent, create }) {
  if (!isCurrent()) return { status: 'abandoned' };
  try {
    if (typeof ownerId !== 'string' || !ownerId.trim()) throw new Error('Search owner is required.');
    const profile = finalResults.discovery_profile || {};
    const entry = await create({
      query: topic,
      level: profile.level || 'researcher',
      goal: profile.goal || 'review',
      recency: profile.recency || 'balanced',
      source_indexes: finalResults.source_indexes || [],
      retrieval_status: finalResults.retrieval_status || 'complete',
      results_summary: `${finalResults.papers?.length || 0} papers, ${finalResults.researchers?.length || 0} researchers`,
      saved: false,
    }, ownerId);
    if (!isCurrent()) return { status: 'abandoned' };
    if (!entry?.id || entry.user_id !== ownerId || entry.query !== topic) {
      return { status: 'unconfirmed' };
    }
    return { status: 'confirmed', id: entry.id };
  } catch {
    return { status: isCurrent() ? 'unconfirmed' : 'abandoned' };
  }
}

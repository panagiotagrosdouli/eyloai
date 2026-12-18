// Search results are user assertions, never independently verified evidence.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const categories = new Set(['preference', 'interest', 'goal', 'project_context', 'other']);

export function validateMemorySearchRows(rows, now = Date.now()) {
  if (!Array.isArray(rows) || rows.length > 5 || !Number.isFinite(now)) {
    throw new Error('EYRA memory search returned invalid results.');
  }
  const seen = new Set();
  const result = [];
  for (const row of rows) {
    const expires = typeof row?.expires_at === 'string' ? Date.parse(row.expires_at) : NaN;
    if (typeof row?.id !== 'string' || !UUID.test(row.id) || seen.has(row.id.toLowerCase())
      || !categories.has(row.category) || row.provenance !== 'user_asserted'
      || typeof row.content !== 'string' || !row.content.trim() || Array.from(row.content).length > 2000
      || !Number.isFinite(row.relevance) || row.relevance < 0 || !Number.isFinite(expires)) {
      throw new Error('EYRA memory search returned an invalid record.');
    }
    seen.add(row.id.toLowerCase());
    // Recheck expiry at consumption time, even if the RPC selected it earlier.
    if (expires <= now) continue;
    result.push({
      id: row.id, category: row.category, content: row.content,
      provenance: 'user_asserted_not_verified_scientific_evidence',
      relevance: Math.min(1, row.relevance), expires_at: row.expires_at,
    });
  }
  return result;
}

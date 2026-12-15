// Pure bounded candidate ranking. The caller must load candidates with verified
// owner authorization and current consent. This module never fetches, embeds or stores text.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REVISION = /^[0-9a-f]{64}$/;
const MAX_CANDIDATES = 250;
const MAX_DIMENSIONS = 3072;
const RRF_K = 60;
const isId = value => typeof value === 'string' && UUID.test(value);
const isRevision = value => typeof value === 'string' && REVISION.test(value);
const isModel = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 128;
const byId = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

// Scaling first keeps finite vectors with extreme magnitudes numerically safe.
function unitVector(vector) {
  if (!Array.isArray(vector) || vector.length < 2 || vector.length > MAX_DIMENSIONS) return null;
  let scale = 0;
  for (const x of vector) {
    if (!Number.isFinite(x)) return null;
    scale = Math.max(scale, Math.abs(x));
  }
  if (scale === 0) return null;
  const scaled = vector.map(x => x / scale);
  const norm = Math.sqrt(scaled.reduce((sum, x) => sum + x * x, 0));
  return scaled.map(x => x / norm);
}
function cosine(left, right) {
  return Math.max(-1, Math.min(1, left.reduce((sum, x, i) => sum + x * right[i], 0)));
}
function ranked(items, key) {
  const sorted = items.filter(item => item[key] !== null).sort((a, b) => b[key] - a[key] || byId(a,b));
  const ranks = new Map();
  let rank = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (i === 0 || sorted[i][key] !== sorted[i-1][key]) rank = i + 1;
    ranks.set(sorted[i].id, rank);
  }
  return ranks;
}

/** Candidate revisions are SHA-256 digests of the exact canonical embedded content.
 * Scores are ranking signals, not confidence or scientific evidence.
 * minCosine is an explicit, caller-calibrated policy; do not infer it from a model name.
 */
export function rankHybridMemory({ ownerId, memoryConsent, semanticConsent = false, consentEpoch = null, candidates = [], queryEmbedding = null, minCosine = null, limit = 5, now = Date.now() }) {
  if (!isId(ownerId) || typeof memoryConsent !== 'boolean' || typeof semanticConsent !== 'boolean'
    || !Number.isInteger(limit) || limit < 1 || limit > 5 || !Number.isFinite(now)) throw new Error('Invalid memory ranking policy.');
  if (!memoryConsent) return { mode: 'disabled', matches: [], omitted: { expired: 0, unusableEmbedding: 0 } };
  if (!Array.isArray(candidates) || candidates.length > MAX_CANDIDATES) throw new Error('Invalid memory candidate pool.');
  let query = null;
  if (semanticConsent && queryEmbedding !== null) {
    if (!isId(consentEpoch) || queryEmbedding?.consentEpoch !== consentEpoch
      || !isModel(queryEmbedding?.model) || !Number.isFinite(minCosine) || minCosine <= 0 || minCosine > 1
      || !(query = unitVector(queryEmbedding.vector))) throw new Error('Invalid semantic query policy.');
  }
  const seen = new Set();
  const usable = [];
  const omitted = { expired: 0, unusableEmbedding: 0 };
  for (const row of candidates) {
    const expires = typeof row?.expires_at === 'string' ? Date.parse(row.expires_at) : NaN;
    if (!isId(row?.id) || row.user_id !== ownerId || seen.has(row.id.toLowerCase())
      || !isRevision(row.revision) || row.provenance !== 'user_asserted' || !Number.isFinite(expires)
      || (row.lexicalScore !== null && (!Number.isFinite(row.lexicalScore) || row.lexicalScore < 0))) throw new Error('Unverified memory candidate.');
    const id = row.id.toLowerCase();
    seen.add(id);
    if (expires <= now) { omitted.expired++; continue; }
    let semantic = null;
    if (query) {
      const emb = row.embedding;
      const vector = emb?.model === queryEmbedding.model && emb.revision === row.revision && emb.consentEpoch === consentEpoch ? unitVector(emb.vector) : null;
      if (!vector || vector.length !== query.length) omitted.unusableEmbedding++;
      else {
        const score = cosine(query, vector);
        if (score >= minCosine) semantic = score;
      }
    }
    usable.push({ id, lexical: row.lexicalScore > 0 ? row.lexicalScore : null, semantic });
  }
  const lexical = ranked(usable, 'lexical');
  const semantic = ranked(usable, 'semantic');
  const matches = usable.flatMap(row => {
    const lexicalRank = lexical.get(row.id) ?? null;
    const semanticRank = semantic.get(row.id) ?? null;
    if (lexicalRank === null && semanticRank === null) return [];
    const score = (lexicalRank === null ? 0 : 1 / (RRF_K + lexicalRank))
      + (semanticRank === null ? 0 : 1 / (RRF_K + semanticRank));
    return [{ id: row.id, lexicalRank, semanticRank, cosine: row.semantic, score, provenance: 'user_asserted_not_verified_scientific_evidence' }];
  }).sort((a,b) => b.score - a.score || byId(a,b)).slice(0,limit);
  return { mode: query ? 'hybrid' : 'lexical', matches, omitted };
}

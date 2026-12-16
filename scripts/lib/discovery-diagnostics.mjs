import { canonicalRecordId } from './discovery-metrics.mjs';
import { scholarlyDoi } from '../../src/lib/scholarly-record-identity.mjs';

function anchorRank(top, anchor) {
  if (!anchor) return null;
  const doi = scholarlyDoi(anchor.doi);
  const arxiv = typeof anchor.arxiv === 'string' && /^\d{4}\.\d{5}$/.test(anchor.arxiv) ? anchor.arxiv : '';
  if (!doi && !arxiv) throw new Error('Invalid known-item anchor.');
  const index = top.findIndex(record => {
    const recordDoi = scholarlyDoi(record.doi) || scholarlyDoi(record.url);
    if (doi) return doi === recordDoi;
    if (recordDoi) return recordDoi === '10.48550/arxiv.' + arxiv;
    for (const value of [record.url, record.id]) {
      try {
        const u = new URL(value);
        if (['https:', 'http:'].includes(u.protocol) && ['arxiv.org', 'www.arxiv.org', 'export.arxiv.org'].includes(u.hostname) && !u.username && !u.password && !u.port && u.pathname.replace(/v[1-9]\d*$/, '') === '/abs/' + arxiv) return true;
      } catch { /* Not an arXiv record URL. */ }
    }
    return false;
  });
  return index < 0 ? 0 : index + 1;
}

// Operational diagnostics only. A matching title is not proof of duplicate
// study identity. Missing version flags in historical snapshots are unknown.
export function diagnoseDiscoveryQuery(query) {
  if (!Array.isArray(query?.results)) throw new Error('Results must be an array.');
  const top = query.results.slice(0, 10);
  const ids = new Set(top.map(canonicalRecordId));
  const titleGroups = new Map();
  for (const record of top) {
    const title = typeof record.title === 'string' ? record.title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() : '';
    if (title.length < 25 || title.split(' ').length < 5) continue;
    const group = titleGroups.get(title) || new Set();
    group.add(canonicalRecordId(record));
    titleGroups.set(title, group);
  }
  const sources = query.source_status;
  if (sources !== undefined && (!Array.isArray(sources) || !sources.length ||
      sources.some(s => !s || typeof s.id !== 'string' || !s.id.trim() || !['available', 'unavailable'].includes(s.status)) ||
      new Set(sources.map(s => s.id)).size !== sources.length)) {
    throw new Error('Invalid source status.');
  }
  const available = sources?.filter(s => s.status === 'available').length ?? null;
  const flagsRecorded = top.filter(r => typeof r.possible_publication_version === 'boolean').length;
  return {
    query_id: query.id,
    known_item_rank_at_10: anchorRank(top, query.anchor),
    returned_top10: top.length,
    exact_identity_duplicates: top.length - ids.size,
    same_title_distinct_identity_groups: [...titleGroups.values()].filter(g => g.size > 1).length,
    possible_version_flagged_records: flagsRecorded === top.length && top.length ? top.filter(r => r.possible_publication_version === true).length : null,
    version_flags_recorded: flagsRecorded,
    provider_availability: sources ? available / sources.length : null,
    available_providers: available,
    attempted_providers: sources?.length ?? null,
    rate_limited_providers: sources?.filter(s => s.error_status === 429 || s.error_code === 'DISCOVERY_RATE_LIMITED').map(s => s.id) ?? null,
    latency_ms: Number.isFinite(query.latency_ms) && query.latency_ms >= 0 ? query.latency_ms : null,
    limitation: 'Operational diagnostics only; exact record identity is not study identity. Same titles are candidates for manual review, not confirmed duplicates. No relevance, citation accuracy or recovery metric is inferred.',
  };
}

import { canonicalRecordId } from './discovery-metrics.mjs';
import { scholarlyDoi } from '../../src/lib/scholarly-record-identity.mjs';

// The capture protocol always requests page one from all five canonical providers.
const EXPECTED_PROVIDER_IDS = ['openalex', 'arxiv', 'europe_pmc', 'crossref', 'semantic_scholar'];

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
  const rank = anchorRank(top, query.anchor);
  const reportedIds = new Set(sources?.map(s => s.id));
  const missingProviderIds = EXPECTED_PROVIDER_IDS.filter(id => !reportedIds.has(id));
  const unexpectedProviderIds = [...reportedIds].filter(id => !EXPECTED_PROVIDER_IDS.includes(id));
  const completeStatus = Boolean(sources && !missingProviderIds.length && !unexpectedProviderIds.length);
  const coverage = !completeStatus ? 'unknown' : available === 0 ? 'outage' : available === sources.length ? 'complete' : 'partial';
  const knownItemStatus = rank === null ? 'not_applicable' : coverage === 'outage' ? 'not_evaluable' : rank > 0 ? 'hit' : coverage === 'complete' ? 'miss' : 'indeterminate_miss';
  const flagsRecorded = top.filter(r => typeof r.possible_publication_version === 'boolean').length;
  return {
    query_id: query.id,
    domain: query.domain ?? null,
    intent: query.intent ?? null,
    provider_coverage: coverage,
    known_item_status: knownItemStatus,
    known_item_rank_at_10: coverage === 'outage' ? null : rank,
    known_item_reciprocal_rank_at_10: coverage === 'complete' && rank !== null ? (rank ? 1 / rank : 0) : null,
    source_diversity_at_10: new Set(top.map(r => r.source_index).filter(Boolean)).size,
    zero_result_search: coverage === 'complete' ? top.length === 0 : null,
    returned_top10: top.length,
    exact_identity_duplicates: top.length - ids.size,
    same_title_distinct_identity_groups: [...titleGroups.values()].filter(g => g.size > 1).length,
    possible_version_flagged_records: flagsRecorded === top.length && top.length ? top.filter(r => r.possible_publication_version === true).length : null,
    version_flags_recorded: flagsRecorded,
    // An incomplete status array is not evidence that every provider was attempted.
    provider_availability: completeStatus ? available / EXPECTED_PROVIDER_IDS.length : null,
    expected_providers: EXPECTED_PROVIDER_IDS.length,
    missing_provider_ids: missingProviderIds,
    unexpected_provider_ids: unexpectedProviderIds,
    available_providers: available,
    attempted_providers: sources?.length ?? null,
    rate_limited_providers: sources?.filter(s => s.error_status === 429 || s.error_code === 'DISCOVERY_RATE_LIMITED').map(s => s.id) ?? null,
    latency_ms: Number.isFinite(query.latency_ms) && query.latency_ms >= 0 ? query.latency_ms : null,
    limitation: 'Operational diagnostics only; exact record identity is not study identity. Same titles are candidates for manual review, not confirmed duplicates. No relevance, citation accuracy or recovery metric is inferred.',
  };
}

/** Complete-provider known-item aggregates only; degraded hits remain visible
 * per query and do not enter this denominator. No human relevance inferred. */
export function summarizeKnownItems(rows) {
  const anchors = rows.filter(r => r.known_item_status !== 'not_applicable');
  const complete = anchors.filter(r => r.provider_coverage === 'complete');
  const hits = complete.filter(r => r.known_item_status === 'hit').length;
  return {
    anchors_attempted: anchors.length,
    complete_provider_queries: complete.length,
    excluded_degraded_or_unknown: anchors.length - complete.length,
    hits_at_10: hits,
    hit_rate_at_10: complete.length ? hits / complete.length : null,
    mrr_at_10: complete.length ? complete.reduce((sum, r) => sum + r.known_item_reciprocal_rank_at_10, 0) / complete.length : null,
    limitation: 'Descriptive complete-provider subset only; no estimate of true recall or general retrieval quality.',
  };
}

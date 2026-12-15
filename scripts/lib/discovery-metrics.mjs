import { scholarlyDoi } from '../../src/lib/scholarly-record-identity.mjs';

// Pure information-retrieval metrics. No query/result relevance is inferred by this module.
export const canonicalRecordId = record => {
  const doi = scholarlyDoi(record.doi);
  if (doi) return `doi:${doi}`;
  const id = String(record.id || '').trim().toLowerCase();
  if (!id) throw new Error('Result is missing an ID and a DOI.');
  return `id:${id}`;
};

export function precisionAtK(grades, k = 5, threshold = 2) {
  if (!Number.isInteger(k) || k < 1) throw new Error('k must be a positive integer.');
  // A search returning 3 relevant papers for P@5 has 3/5, not 3/3.
  return grades.slice(0, k).filter(grade => grade >= threshold).length / k;
}

export function dcgAtK(grades, k = 10) {
  if (!Number.isInteger(k) || k < 1) throw new Error('k must be a positive integer.');
  return grades.slice(0, k).reduce((sum, grade, index) =>
    sum + (2 ** grade - 1) / Math.log2(index + 2), 0);
}

export function ndcgAtK(grades, idealGrades, k = 10) {
  const ideal = [...idealGrades].sort((a, b) => b - a);
  const max = dcgAtK(ideal, k);
  return max ? dcgAtK(grades, k) / max : 0;
}

export function evaluateQuery({ results, judgments, k = 10, latency_ms = null, source_status = null }) {
  if (!Array.isArray(results) || !Array.isArray(judgments)) throw new Error('results and judgments must be arrays.');
  if (latency_ms !== null && (!Number.isFinite(latency_ms) || latency_ms < 0)) throw new Error('Invalid latency_ms.');
  let availability = null;
  if (source_status !== null) {
    if (!Array.isArray(source_status) || !source_status.length ||
        source_status.some(s => !['available', 'unavailable'].includes(s.status) || !s.label?.trim()) ||
        new Set(source_status.map(s => s.label)).size !== source_status.length) throw new Error('Invalid source_status.');
    availability = source_status.filter(s => s.status === 'available').length / source_status.length;
    if (!availability) throw new Error('No available providers. An outage cannot be scored as an empty search.');
  }
  const map = new Map();
  for (const row of judgments) {
    if (![0, 1, 2, '0', '1', '2'].includes(row.grade)) throw new Error('Grades must be 0, 1 or 2.');
    if (!row.record_id) throw new Error('Judgments require record_id.');
    if (map.has(row.record_id)) throw new Error(`Duplicate judgment: ${row.record_id}`);
    map.set(row.record_id, Number(row.grade));
  }
  const seen = new Set();
  const top = results.slice(0, k);
  const duplicates = top.filter(row => {
    const id = canonicalRecordId(row);
    if (seen.has(id)) return true;
    seen.add(id);
    return false;
  }).length;
  // This evaluator measures the frozen single-system top-k pool, not pooled
  // cross-system recall. Extra labels would distort the ideal DCG denominator.
  const unexpected = [...map.keys()].filter(id => !seen.has(id));
  if (unexpected.length) throw new Error('Judgments outside the frozen top-' + k + ' pool: ' + unexpected.join(', '));
  const missing = top.map(canonicalRecordId).filter(id => !map.has(id));
  // Never turn missing labels into zero-relevance labels: that biases metrics.
  if (missing.length) throw new Error(`Unjudged top-${k} records: ${missing.join(', ')}`);
  const credited = new Set();
  const grades = top.map(row => {
    const id = canonicalRecordId(row);
    if (credited.has(id)) return 0; // Duplicate occupies a rank but earns no extra relevance credit.
    credited.add(id);
    return map.get(id);
  });
  const idealGrades = judgments.map(row => Number(row.grade));
  const sources = new Set(top.map(row => row.source_index).filter(Boolean));
  return {
    latency_ms, provider_availability: availability,
    precision_at_5: precisionAtK(grades, 5),
    precision_at_10: precisionAtK(grades, 10),
    ndcg_at_10: ndcgAtK(grades, idealGrades, 10),
    judged_at_10: top.length,
    duplicates_at_10: duplicates,
    duplicate_rate_at_10: top.length ? duplicates / top.length : 0,
    sources_at_10: sources.size,
    zero_results: results.length === 0,
  };
}

export function summarize(rows) {
  if (!rows.length) throw new Error('No evaluated queries.');
  const times = rows.map(row => row.latency_ms).filter(Number.isFinite).sort((a, b) => a - b);
  const availability = rows.map(row => row.provider_availability).filter(Number.isFinite);
  const mean = key => rows.reduce((sum, row) => sum + Number(row[key] || 0), 0) / rows.length;
  return {
    timed_queries: times.length,
    latency_p50_ms: times[Math.ceil(times.length * 0.5) - 1] ?? null,
    latency_p95_ms: times[Math.ceil(times.length * 0.95) - 1] ?? null,
    queries_with_provider_status: availability.length,
    mean_provider_availability: availability.length ? availability.reduce((a, b) => a + b, 0) / availability.length : null,
    queries: rows.length, precision_at_5: mean('precision_at_5'),
    precision_at_10: mean('precision_at_10'),
    ndcg_at_10: mean('ndcg_at_10'), duplicate_rate_at_10: mean('duplicate_rate_at_10'),
    zero_result_rate: rows.filter(row => row.zero_results).length / rows.length,
    mean_source_diversity_at_10: mean('sources_at_10'),
  };
}

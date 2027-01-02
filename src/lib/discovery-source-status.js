export const PAPER_INDEX_SOURCE_IDS = Object.freeze([
  'openalex',
  'arxiv',
  'europe_pmc',
  'crossref',
  'semantic_scholar',
]);

export function countAvailablePaperIndexes(sourceStatuses = []) {
  if (!Array.isArray(sourceStatuses)) return 0;
  // A contradictory or malformed status for an index cannot establish
  // availability. Repeated consistent receipts still count once.
  const availableIds = new Set();
  const uncertainIds = new Set();
  for (const source of sourceStatuses) {
    if (!source || typeof source !== 'object' || Array.isArray(source)
      || !PAPER_INDEX_SOURCE_IDS.includes(source.id)) continue;
    if (source.status === 'available') availableIds.add(source.id);
    else uncertainIds.add(source.id);
  }
  return PAPER_INDEX_SOURCE_IDS.filter(id => availableIds.has(id) && !uncertainIds.has(id)).length;
}

/** The list is representative when most paper indexes answered; one busy index does not change it. */
export function enoughPaperIndexes(sourceStatuses = []) {
  const asked = new Set((Array.isArray(sourceStatuses) ? sourceStatuses : []).map(source => source?.id).filter(id => PAPER_INDEX_SOURCE_IDS.includes(id)));
  return !asked.size || countAvailablePaperIndexes(sourceStatuses) * 2 > asked.size;
}

export function httpStatusFromError(error) {
  if (Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599) return error.status;
  const message = error instanceof Error ? error.message : String(error || '');
  const match = message.match(/\b([45]\d{2})\b/);
  return match ? Number(match[1]) : null;
}

export function formatUnavailableSource(source) {
  const label = String(source?.label || 'Research source');
  if (['DISCOVERY_RATE_LIMIT_UNAVAILABLE', 'PROVIDER_COORDINATION_UNAVAILABLE'].includes(source?.error_code)) return `${label} could not be reached through EYLO’s research connection`;
  if (source?.error_code === 'DISCOVERY_RATE_LIMITED') return `${label} was not requested because EYLO’s search limit was reached`;
  if (source?.error_code === 'SOURCE_COORDINATION_DEFERRED') return `${label} was temporarily deferred by EYLO’s research connection`;
  if (source?.error_code === 'SOURCE_TIMEOUT') return label + ' timed out. Please retry.';
  if (source?.error_code === 'INVALID_SOURCE_RESPONSE') return `${label} returned an invalid scholarly response (HTTP 502)`;
  const status = Number(source?.error_status);
  if (status === 429) return `${label} is rate limited (HTTP 429)`;
  if (status >= 500 && status <= 599) return `${label} is temporarily unavailable (HTTP ${status})`;
  if (status >= 400 && status <= 499) return `${label} returned HTTP ${status}`;
  return `${label} did not respond`;
}

/** An outage across every provider is not a partial retrieval. */
export function formatRetrievalWarning(sourceStatuses = []) {
  if (!sourceStatuses.length) return '';
  const unavailable = sourceStatuses.filter(source => source.status === 'unavailable');
  if (!unavailable.length) return '';
  const allUnavailable = unavailable.length === sourceStatuses.length;
  const prefix = allUnavailable ? 'Live retrieval unavailable' : 'Partial live retrieval';
  return `${prefix}: ${unavailable.map(formatUnavailableSource).join('; ')}.`;
}

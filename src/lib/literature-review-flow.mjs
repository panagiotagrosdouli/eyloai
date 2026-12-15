import { FULL_TEXT_DECISIONS, REVIEW_SCREENING_LIMIT, SCREENING_DECISIONS } from './literature-review-protocol.mjs';

/** Record-level flow only, not a completed PRISMA diagram or a unique study count.
 * @param {Record<string, any>} protocol
 * @param {string[]} authorizedPaperIds
 */
export function reviewScreeningFlow(protocol, authorizedPaperIds) {
  const unavailable = reason => ({ available: /** @type {const} */ (false), reason });
  if (!Array.isArray(protocol?.screening) || !Array.isArray(authorizedPaperIds) || protocol.screening.length > REVIEW_SCREENING_LIMIT) return unavailable('Invalid or oversized screening log.');
  const authorized = new Set(authorizedPaperIds.filter(id => typeof id === 'string' && id.trim() && id === id.trim()));
  const seen = new Set();
  const counts = { recorded: 0, titleIncluded: 0, titleExcluded: 0, titlePending: 0, fullTextIncluded: 0, fullTextExcluded: 0, notRetrieved: 0, fullTextPending: 0 };
  const reasons = new Map();
  for (const row of protocol.screening) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || typeof row.paper_id !== 'string' || row.paper_id.length > 150 || !authorized.has(row.paper_id) || seen.has(row.paper_id) || !SCREENING_DECISIONS.includes(row.decision)) return unavailable('Resolve invalid, duplicate or unavailable publication records first.');
    const reason = typeof row.reason === 'string' ? row.reason.trim() : '';
    if (row.reason !== undefined && (typeof row.reason !== 'string' || row.reason.length > 500)) return unavailable('Correct invalid screening reasons first.');
    if (row.decision === 'exclude' && !reason) return unavailable('Complete all title/abstract exclusion reasons first.');
    seen.add(row.paper_id);
    counts.recorded++;
    const fullStatus = row.full_text_decision === undefined ? 'not_assessed' : row.full_text_decision;
    const fullReason = typeof row.full_text_reason === 'string' ? row.full_text_reason.trim() : '';
    if (!FULL_TEXT_DECISIONS.includes(fullStatus) || (row.full_text_reason !== undefined && (typeof row.full_text_reason !== 'string' || row.full_text_reason.length > 500)) || (fullStatus === 'not_assessed' && fullReason) || (fullStatus !== 'not_assessed' && (row.decision !== 'include' || !fullReason))) return unavailable('Resolve incomplete or inconsistent full-text decisions first.');
    if (row.decision === 'undecided') counts.titlePending++;
    else if (row.decision === 'exclude') counts.titleExcluded++;
    else {
      counts.titleIncluded++;
      if (fullStatus === 'include') counts.fullTextIncluded++;
      else if (fullStatus === 'exclude') {
        counts.fullTextExcluded++;
        reasons.set(fullReason, (reasons.get(fullReason) || 0) + 1);
      } else if (fullStatus === 'not_retrieved') counts.notRetrieved++;
      else counts.fullTextPending++;
    }
  }
  return {
    available: /** @type {const} */ (true),
    counts,
    fullTextExclusionReasons: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a,b) => b.count - a.count || a.reason.localeCompare(b.reason)),
    limitation: 'Recorded publication rows only. Search identification totals, duplicate removals, and unique study counts are not established by this log. No PRISMA compliance claim.',
  };
}

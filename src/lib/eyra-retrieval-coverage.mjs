// Derive a bounded UI notice from the retrieval outcome, never the model text.
// Unknown coverage is not complete coverage. This is not scientific validation.
export function retrievalCoverageIncomplete(groups, failedCount) {
  if (!Number.isSafeInteger(failedCount) || failedCount !== 0) return true;
  if (!groups || typeof groups !== 'object' || Array.isArray(groups) || !Object.keys(groups).length) return true;
  if (groups?.papers) {
    const status = groups.papers.status;
    if (!Array.isArray(status) || !status.length || status.some(row => row?.status !== 'available')) return true;
  }
  if (groups?.funding && groups.funding.partial_results !== false) return true;
  return false;
}

/** Keep the static notice in the answer text so existing cloud snapshots,
 * exports, copy and Idea Vault retain the limitation without a new schema.
 * @param {any} evidence
 */
export function retrievalCoverageNotice(evidence) {
  return evidence?.attempted === true && evidence.coverageIncomplete === true
    ? evidence.greek === true
      ? 'Κάποιες πηγές δεν απάντησαν. Η αναζήτηση δεν είναι πλήρης, οπότε μπορεί να υπάρχουν και άλλες μελέτες.'
      : 'Retrieval limitation: some requested sources were unavailable or their coverage was not confirmed. This is not an exhaustive search; missing records do not establish nonexistence.'
    : '';
}

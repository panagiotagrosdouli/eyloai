// Client-side receipt and editor guards. PostgreSQL RLS remains authoritative.
const record = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const identity = value => typeof value === 'string' && Boolean(value) && value === value.trim();

export function canReviewSnapshot(submission, connections, ownerId) {
  if (!identity(ownerId) || !record(submission) || !identity(submission.id)
    || !identity(submission.user_id) || submission.reviewer_id !== ownerId
    || submission.user_id === ownerId || !identity(submission.authorization_connection_id)
    || !Array.isArray(connections)) return false;
  // Ambiguous grant identities must not authorize a review, even when one
  // duplicate happens to be accepted.
  const matches = connections.filter(connection => connection?.id === submission.authorization_connection_id);
  if (matches.length !== 1 || !record(matches[0])) return false;
  const connection = matches[0];
  return connection.status === 'accepted'
    && ((connection.user_id === ownerId && connection.recipient_id === submission.user_id)
      || (connection.recipient_id === ownerId && connection.user_id === submission.user_id));
}
// Apply before setting workspace state, so exports and revision helpers use
// the same access rules as the editor, including after a reconnection.
export function visiblePeerRecords(submissions, reviews, connections, ownerId) {
  const snapshots = new Map();
  for (const row of Array.isArray(submissions) ? submissions : []) {
    if (!record(row) || !identity(row.id)) continue;
    if (snapshots.has(row.id)) {
      snapshots.set(row.id, null);
      continue;
    }
    const author = identity(ownerId) && row.user_id === ownerId;
    snapshots.set(row.id, author || canReviewSnapshot(row, connections, ownerId) ? row : null);
  }
  const feedback = (Array.isArray(reviews) ? reviews : []).filter(row => {
    if (!record(row) || !identity(row.id) || !identity(row.user_id)) return false;
    const snapshot = snapshots.get(row.submission_id);
    if (!snapshot || snapshot.reviewer_id !== row.user_id || row.user_id === snapshot.user_id) return false;
    return row.status === 'submitted' || (row.status === 'draft' && row.user_id === ownerId);
  });
  return {
    eylo_peer_submissions: [...snapshots.values()].filter(Boolean),
    eylo_peer_reviews: feedback,
  };
}
export function preparePeerReview(review, submission, connections, ownerId, status) {
  if (!canReviewSnapshot(submission, connections, ownerId) || !record(review) || review.submission_id !== submission.id)
    throw new Error('Review authorization could not be verified. Reload the workspace.');
  if (review.status !== 'draft' || (review.id && (review.user_id !== ownerId || typeof review.updated_date !== 'string' || !Number.isFinite(Date.parse(review.updated_date)))))
    throw new Error('Only your current private draft can be edited.');
  if (!['draft', 'submitted'].includes(status)) throw new Error('Invalid review status.');
  for (const [field, limit] of /** @type {const} */ ([['summary',6000], ['strengths',4000], ['concerns',4000]])) {
    if (typeof review[field] !== 'string' || review[field].length > limit) throw new Error('Invalid or oversized review field.');
  }
  if (status === 'submitted' && !review.summary.trim()) throw new Error('Enter a review summary before final submission.');
  return {summary:review.summary, strengths:review.strengths, concerns:review.concerns, status};
}
export function verifyPeerReviewReceipt(rows, {ownerId, submissionId, reviewId, patch}) {
  const row = Array.isArray(rows) && rows.length === 1 ? rows[0] : null;
  if (!record(row) || !identity(row.id) || !identity(ownerId) || !identity(submissionId) || (reviewId && row.id !== reviewId)
    || row.user_id !== ownerId || row.submission_id !== submissionId
    || typeof row.updated_date !== 'string' || !Number.isFinite(Date.parse(row.updated_date))
    || Object.keys(patch).some(key => row[key] !== patch[key]))
    throw new Error('The saved review could not be verified. Reload before retrying.');
  return row;
}

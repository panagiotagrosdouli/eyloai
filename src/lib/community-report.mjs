const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const COMMUNITY_REPORT_CATEGORIES = Object.freeze([
  'Spam or scam',
  'Harassment or abuse',
  'Private information',
  'Other',
]);

/** @param {{postId?: string, postOwnerId?: string, reporterId?: string, category?: string, details?: string}} options */
export function buildCommunityReportFeedback({ postId, postOwnerId, reporterId, category, details = '' } = {}) {
  if (!UUID.test(postId || '') || !UUID.test(postOwnerId || '') || !UUID.test(reporterId || '')) {
    throw new TypeError('A community report requires a valid post and authenticated account.');
  }
  if (postOwnerId === reporterId) throw new Error('You cannot report your own post.');
  if (!COMMUNITY_REPORT_CATEGORIES.includes(category)) throw new TypeError('Choose a supported report reason.');
  if (typeof details !== 'string' || details.length > 2000) throw new TypeError('Report details must be 2,000 characters or fewer.');

  const body = [
    'Community post report',
    `Post ID: ${postId}`,
    `Post author ID: ${postOwnerId}`,
    `Reason: ${category}`,
    `Details: ${details.trim() || '(none provided)'}`,
  ].join('\n');
  return { category: 'experience', body };
}

export function parseCommunityReportFeedback(value) {
  if (typeof value !== 'string' || !value.startsWith('Community post report\n')) return null;
  const postId = value.match(/^Post ID: ([0-9a-f-]{36})$/im)?.[1] || '';
  const postOwnerId = value.match(/^Post author ID: ([0-9a-f-]{36})$/im)?.[1] || '';
  const reason = value.match(/^Reason: (.+)$/im)?.[1] || '';
  const details = value.match(/^Details: ([\s\S]*)$/im)?.[1] || '';
  if (!UUID.test(postId) || !UUID.test(postOwnerId) || !COMMUNITY_REPORT_CATEGORIES.includes(reason)) return null;
  return { postId, postOwnerId, reason, details: details === '(none provided)' ? '' : details };
}

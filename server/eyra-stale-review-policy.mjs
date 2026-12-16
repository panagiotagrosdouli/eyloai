// A retry repairs ledger markers only; it never authorizes tool execution.
export const STALE_REVIEW_CODE = 'STALE_RUN_REQUIRES_MANUAL_REVIEW';

export function staleReviewMode(run, now = Date.now()) {
  if (run?.status === 'needs_review' && run.error_code === STALE_REVIEW_CODE) return 'reconcile';
  if (run?.status !== 'running') return 'reject';
  const updated = typeof run.updated_at === 'string' ? Date.parse(run.updated_at) : NaN;
  return Number.isFinite(now) && Number.isFinite(updated) && now - updated >= 30 * 60 * 1000
    ? 'transition' : 'reject';
}

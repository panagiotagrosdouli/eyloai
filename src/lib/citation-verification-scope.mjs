// A result belongs to the exact saved-record snapshot and active account.
// This key is only for local React state identity, not authorization or persistence.
export function citationVerificationScopeKey(ownerId, paper) {
  const scalar = value => typeof value === 'string' || typeof value === 'number' && Number.isFinite(value) ? value : null;
  return JSON.stringify([
    scalar(ownerId), scalar(paper?.id), scalar(paper?.project_id),
    scalar(paper?.doi), scalar(paper?.title), scalar(paper?.authors), scalar(paper?.year), scalar(paper?.url),
  ]);
}

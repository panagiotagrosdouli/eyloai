/** Check the current saved local snapshot before a manual scan starts or commits. */
export function isCurrentActiveWatchlist(rows, requested) {
  if (!Array.isArray(rows) || typeof requested?.id !== 'string' || !requested.id
    || typeof requested.query !== 'string' || !requested.query.trim()
    || typeof requested.type !== 'string' || !requested.type) return false;
  const matching = rows.filter(row => row?.id === requested.id);
  if (matching.length !== 1) return false;
  const current = matching[0];
  return current.active === true && current.query === requested.query && current.type === requested.type;
}

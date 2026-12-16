// Crossmark update types: https://www.crossref.org/documentation/crossmark/participating-in-crossmark
const labels = Object.freeze({
  retraction: 'Retraction notice', partial_retraction: 'Partial retraction notice',
  expression_of_concern: 'Expression of concern', withdrawal: 'Withdrawal notice',
  correction: 'Correction notice', corrigendum: 'Corrigendum', erratum: 'Erratum',
  new_version: 'New version notice', new_edition: 'New edition notice',
  removal: 'Removal notice', addendum: 'Addendum', clarification: 'Clarification',
});

// Preserve supplied precision. An invalid full date must not become a valid year-only date.
export function crossrefNoticeDate(parts) {
  if (!Array.isArray(parts) || parts.length < 1 || parts.length > 3 || !Array.from(parts).every(Number.isInteger)) return null;
  const [year, month, day] = parts;
  if (year < 1000 || year > 9999) return null;
  if (parts.length === 1) return String(year);
  if (month < 1 || month > 12) return null;
  const prefix = `${year}-${String(month).padStart(2, '0')}`;
  if (parts.length === 2) return prefix;
  if (day < 1 || day > 31) return null;
  const date = `${prefix}-${String(day).padStart(2, '0')}`;
  const parsed = new Date(date);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
}

/** Only explicit provider types, never infer status from titles or free-text labels. */
export function describeCrossrefIntegrityNotice(update, workType) {
  const type = typeof update?.type === 'string' ? update.type.trim().toLowerCase() : '';
  const kind = Object.hasOwn(labels, type) ? type : 'unknown';
  const label = kind === 'new_version' && workType === 'posted-content'
    ? 'New version of posted content' : labels[kind] || 'Unclassified update notice';
  return { kind, label, noticeDate: crossrefNoticeDate(update?.updated?.['date-parts']?.[0]) };
}

/** Signals apply only to the queried work, not to an article described by the inverse update-to relation. */
export function crossrefIntegrityCaution(signals) {
  const kinds = new Set(signals.map(signal => signal.kind));
  if (kinds.has('retraction')) return 'retracted';
  if (kinds.has('partial_retraction')) return 'partially_retracted';
  if (kinds.has('withdrawal') || kinds.has('removal')) return 'withdrawn_or_removed';
  if (kinds.has('expression_of_concern')) return 'expression_of_concern';
  return signals.length ? 'review_updates' : 'not_assessed';
}

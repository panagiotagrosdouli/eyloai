// Official notices can run to thousands of words each. Send EYRA a bounded
// excerpt of every record, so a full result page still fits the request limit.
const FIELD_LIMITS = Object.freeze({
  title: 220, agency: 120, organizer: 120, eligibility: 240, deadline: 60, amount: 120, categories: 120,
});
const RECORD_BUDGET = 13_000;
const MIN_DESCRIPTION = 120;
const MAX_DESCRIPTION = 700;

const flat = value => (Array.isArray(value) ? value.map(flat).filter(Boolean).join('; ')
  : value == null || typeof value === 'object' ? '' : String(value)).replace(/\s+/g, ' ').trim();
const cut = (value, limit) => {
  const text = flat(value);
  return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text;
};

/** One JSON line per record, in order, with every id intact. */
export function fundingPromptRecords(items = []) {
  const bounded = (Array.isArray(items) ? items : []).map(item => ({
    id: item.id,
    ...Object.fromEntries(Object.entries(FIELD_LIMITS)
      .map(([key, limit]) => [key, cut(item[key], limit)]).filter(([, value]) => value)),
    description: flat(item.description),
  }));
  if (!bounded.length) return '';
  const fixed = bounded.reduce((total, { description: _description, ...rest }) => total + JSON.stringify(rest).length + 20, 0);
  const share = Math.floor((RECORD_BUDGET - fixed) / bounded.length);
  const limit = Math.min(MAX_DESCRIPTION, Math.max(MIN_DESCRIPTION, share));
  return bounded.map(item => JSON.stringify({ ...item, description: cut(item.description, limit) })).join('\n');
}

/** What the funding search could not confirm, in the user's words. */
export function fundingCoverageNotice(meta) {
  if (!meta?.partial_results) return '';
  const missing = Array.isArray(meta.unavailable_sources) ? meta.unavailable_sources : null;
  if (missing?.length) return `${missing.join(' and ')} did not answer; results are incomplete.`;
  if (missing) return 'Some provider records had no verifiable official link and were left out.';
  return 'One official provider was unavailable; results may be incomplete.';
}

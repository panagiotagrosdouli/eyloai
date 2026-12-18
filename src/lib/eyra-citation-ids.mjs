const CITATION_ID = /^(?:P|R|I|F)[1-9]\d{0,2}$/;

/** Count ambiguity before filtering unsafe links or limiting the visible list. */
function uniqueRecords(sources) {
  const records = Array.isArray(sources) ? sources : [];
  const counts = new Map();
  for (const source of records) {
    if (typeof source?.id === 'string' && CITATION_ID.test(source.id)) {
      counts.set(source.id, (counts.get(source.id) || 0) + 1);
    }
  }
  return records.filter(source => counts.get(source?.id) === 1);
}

export function uniqueEyraSourceRecords(sources) {
  return uniqueRecords(sources).filter(source => isSafeEyraSourceUrl(source.url));
}

// Local report manifests carry positional IDs only. Never return them as links.
export function checkReportCitationIds(answer, sources) {
  const { valid, invalidIds, citedIds } = checkAgainstRecords(answer, uniqueRecords(sources));
  return { valid, invalidIds, citedIds };
}

/**
 * Check reference identifiers, not scientific claim support.
 * Accept individual IDs and comma/semicolon-separated groups of full IDs.
 * Citation-like ranges or malformed groups are rejected rather than guessed.
 */
export function checkEyraCitationIds(answer, sources = []) {
  return checkAgainstRecords(answer, uniqueEyraSourceRecords(sources));
}

function checkAgainstRecords(answer, records) {
  const allowed = new Set(records.map(source => source.id));
  const cited = new Set();
  const invalid = new Set();
  const text = typeof answer === 'string' ? answer : '';
  for (const match of text.matchAll(/\[([^\[\]\r\n]*)\]/g)) {
    // Escaped brackets in provider metadata are literal text, not citations.
    let slashes = 0;
    for (let i = match.index - 1; i >= 0 && text[i] === '\\'; i--) slashes++;
    if (slashes % 2) continue;
    const token = match[1].trim();
    if (!/^[PRIF]\s*\d/i.test(token)) continue;
    const parts = token.split(/[,;]/).map(part => part.trim());
    if (parts.some(part => !CITATION_ID.test(part))) {
      invalid.add(token);
      continue;
    }
    for (const id of parts) {
      cited.add(id);
      if (!allowed.has(id)) invalid.add(id);
    }
  }
  const citedIds = [...cited];
  return {
    valid: invalid.size === 0,
    invalidIds: [...invalid],
    citedIds,
    citedSources: records.filter(source => cited.has(source.id)),
  };
}

/** External source navigation never uses javascript:, data:, file: or URL credentials. */
export function isSafeEyraSourceUrl(input) {
  if (typeof input !== 'string' || !input || input.length > 2000 || /[\u0000-\u0020\u007f\\]/u.test(input)) return false;
  if (!/^https?:\/\/[^/?#]/i.test(input) || /\s/u.test(input)) return false;
  try {
    const url = new URL(input);
    return (url.protocol === 'https:' || url.protocol === 'http:')
      && !url.username && !url.password
      && Boolean(url.hostname);
  } catch {
    return false;
  }
}

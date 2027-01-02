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

// The model sometimes writes "(P1, P3)" or "supported by P6". Put supplied record
// IDs in brackets so that they are checked and linked like every other citation.
// Other uses, such as "the P1 receptor", and unknown IDs stay as written.
const ID = '[PRIF][1-9]\\d{0,2}';
const ID_LIST = `${ID}(?:\\s*(?:,|;|&|and|και)\\s*${ID})*`;
const BARE_GROUP = new RegExp(`\\((${ID_LIST})\\)`, 'g');
const BARE_AFTER = new RegExp(`(?<=(?:^|[^\\p{L}])(?:by|from|per|see|cite|cites|cited|paper|papers|record|records|source|sources|βλ\\.|βλέπε|πηγή|πηγές|άρθρο|άρθρα|μελέτη|μελέτες|εγγραφή|εγγραφές)\\s+)(${ID_LIST})(?![\\p{L}\\p{N}\\]-])`, 'giu');

export function bracketEyraCitations(answer, sources = []) {
  if (typeof answer !== 'string') return '';
  const allowed = new Set(uniqueRecords(sources).map(source => source.id));
  const bracket = (whole, list) => {
    const ids = list.match(new RegExp(ID, 'g')) || [];
    return ids.length && ids.every(id => allowed.has(id)) ? `[${ids.join(', ')}]` : whole;
  };
  return answer.replace(BARE_GROUP, bracket).replace(BARE_AFTER, bracket);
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

/** For display only: [P1] and [P1, P2] open the record they cite. The stored answer keeps plain IDs. */
export function linkEyraCitations(text, sources) {
  const urls = new Map((Array.isArray(sources) ? sources : []).filter(source => isSafeEyraSourceUrl(source?.url)).map(source => [source.id, source.url]));
  return String(text || '').replace(/\[([PRIF]\d{1,2}(?:\s*,\s*[PRIF]\d{1,2})*)\](?!\()/g, (whole, ids) => {
    const parts = ids.split(/\s*,\s*/);
    return parts.every(id => urls.has(id)) ? parts.map(id => `[\\[${id}\\]](<${urls.get(id)}>)`).join(' ') : whole;
  });
}

import { apiUrl } from './api-url.js';
import { englishTopic } from './eyra-retrieval-plan.mjs';
import { classifyRemotiveLocation, filterCareerItemsByRegion, normalizeRemotiveItem, parseRemotiveSnapshot, remotiveSnapshotAgeHours } from './remotive-feed.mjs';
const REMOTIVE_SNAPSHOT_URL = 'https://raw.githubusercontent.com/panagiotagrosdouli/eyloai/career-feed/remotive-jobs.json';
function requestSignal(signal) {
  const timeout = AbortSignal.timeout(15000);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

const REMOTIVE_ATTRIBUTION_URL = 'https://remotive.com/remote-jobs/api';

export async function searchCareers(query, page = 0, signal) {
  const cleanQuery = String(query || '').trim().slice(0, 180);
  if (cleanQuery.length < 2) throw new Error('Enter at least two characters to search research roles.');
  const params = new URLSearchParams({ q: cleanQuery, page: String(page) });
  const response = await fetch(apiUrl('/api/euraxess?' + params.toString()), {
    headers: { accept: 'application/json' },
    signal: requestSignal(signal),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Research role search is unavailable.');
  if (!Array.isArray(result.items)) throw new Error('Research role search returned an invalid response. Please retry.');
  return {
    ...result,
    items: result.items.map(item => ({ ...classifyRemotiveLocation(item.country), ...item })),
  };
}

const STOP_WORDS = new Set(('about after again against all also among another around because been before being between both ' +
  'could each from have into itself more most other over same some such than that their them then there these they ' +
  'this those through under until very what when where which while with within your yours researcher research position ' +
  'experience skills ability knowledge role work team candidate application university project').split(/\s+/));

function normalizeSearchText(value) {
  return String(value || '').toLowerCase()
    .replace(/ph[.\s-]*d\.?/g, 'phd')
    .replace(/post[\s-]+doc(?:toral)?/g, 'postdoctoral')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function searchTerms(query) {
  // Ignore filler only in multi-term queries; a standalone research search
  // remains useful. Role and discipline terms must still match together.
  const terms = [...new Set(normalizeSearchText(query).split(' ').filter(term => term.length > 1))];
  const meaningful = terms.filter(term => !['in', 'on', 'of', 'for', 'and', 'the', 'position', 'positions', 'job', 'jobs'].includes(term)
    && !(term === 'research' && terms.length > 2));
  return meaningful.length ? meaningful : terms;
}

const SEARCH_TERM_VARIANTS = {
  ai: ['ai', 'artificial intelligence', 'artificial intelligent'],
  writer: ['writer', 'copywriter', 'contentwriter'],
  copywriter: ['copywriter', 'writer', 'contentwriter'],
  postdoctoral: ['postdoctoral', 'postdoc', 'post doctoral', 'research fellow', 'research associate'],
  postdoc: ['postdoc', 'postdoctoral', 'post doctoral', 'research fellow', 'research associate'],
  phd: ['phd', 'doctoral', 'doctorate'],
  doctoral: ['doctoral', 'phd', 'doctorate'],
  doctorate: ['doctorate', 'doctoral', 'phd'],
  laboratory: ['laboratory', 'lab'],
  lab: ['lab', 'laboratory'],
  professor: ['professor', 'professorship'],
};

function termMatches(text, term) {
  const normalized = ` ${normalizeSearchText(text)} `;
  const variants = SEARCH_TERM_VARIANTS[term] || [term];
  return variants.some(variant => normalized.includes(
    ` ${normalizeSearchText(variant)} `,
  ));
}

export function cvSearchTerms(text, limit = 6) {
  const words = String(text || '').toLowerCase().match(/[a-z][a-z-]{3,}/g) || [];
  const counts = new Map();
  for (const word of words) {
    if (STOP_WORDS.has(word)) continue;
    counts.set(word, (counts.get(word) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, limit)
    .map(([word]) => word);
}

export function rankCareers(items, cvText, query = '') {
  const words = [...new Set((String(cvText || '').toLowerCase().match(/[a-z][a-z-]{3,}/g) || [])
    .filter(word => !STOP_WORDS.has(word)))];
  const queryTerms = searchTerms(query);
  return items.map(item => {
    const searchable = [item.title, item.organization, item.country, item.description].join(' ').toLowerCase();
    const overlaps = words.filter(word => searchable.includes(word)).slice(0, 8);
    const queryMatches = queryTerms.filter(term => termMatches(searchable, term));
    return {
      ...item,
      match_terms: overlaps,
      match_score: words.length ? Math.round(overlaps.length / Math.min(words.length, 8) * 100) : null,
      query_score: queryTerms.length ? Math.round(queryMatches.length / queryTerms.length * 100) : null,
    };
  }).sort((a, b) => {
    if (words.length) return (b.match_score ?? -1) - (a.match_score ?? -1);
    return (b.query_score ?? -1) - (a.query_score ?? -1);
  });
}


export function normalizeRemotiveSnapshot(snapshot) {
  const parsed = parseRemotiveSnapshot(JSON.stringify(snapshot));
  const ageHours = remotiveSnapshotAgeHours(parsed.retrieved_at);
  return {
    items: parsed.items.slice(0, 500).map(job => ({
      ...normalizeRemotiveItem(job),
      snapshot_retrieved_at: parsed.retrieved_at,
      snapshot_is_stale: ageHours !== null && ageHours > 48,
    })),
    retrieved_at: parsed.retrieved_at,
    age_hours: ageHours,
  };
}

async function loadRemotiveSnapshot(signal) {
  const response = await fetch(REMOTIVE_SNAPSHOT_URL, {
    headers: { accept: 'application/json' },
    signal: requestSignal(signal),
  });
  if (!response.ok) throw new Error('Remotive snapshot returned ' + response.status);
  return normalizeRemotiveSnapshot(await response.json());
}

function itemCompleteness(item) {
  return ['organization', 'country', 'description', 'salary', 'job_type', 'published_at', 'deadline']
    .reduce((score, key) => score + (item[key] ? 1 : 0), 0);
}

export function deduplicateCareerItems(items) {
  const selected = new Map();
  const aliases = new Map();
  let anonymous = 0;
  for (const item of items) {
    const keys = [
      ...(item.id ? [`id:${item.source || 'unknown'}:${item.id}`] : []),
      ...(item.source_url ? [`url:${item.source_url}`] : []),
    ];
    if (!keys.length) {
      selected.set(`anonymous:${anonymous++}`, item);
      continue;
    }
    const existingAlias = keys.find(alias => aliases.has(alias));
    const key = existingAlias ? aliases.get(existingAlias) : keys[0];
    const current = selected.get(key);
    if (!current) {
      selected.set(key, item);
      for (const alias of keys) aliases.set(alias, key);
      continue;
    }
    const newDate = Date.parse(item.published_at || '') || 0;
    const oldDate = Date.parse(current.published_at || '') || 0;
    if (newDate > oldDate || (newDate === oldDate && itemCompleteness(item) > itemCompleteness(current))) {
      selected.set(key, item);
    }
    for (const alias of keys) aliases.set(alias, key);
  }
  return [...selected.values()];
}

export async function loadGeneralCareerListings(signal) {
  const [generalResult, remotiveResult] = await Promise.allSettled([
    (async () => {
      const response = await fetch(apiUrl('/api/general-jobs'), {
        headers: { accept: 'application/json' },
        signal: requestSignal(signal),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'General career listings are unavailable.');
      if (!Array.isArray(result.items)) throw new Error('Research role search returned an invalid response. Please retry.');
  return result;
    })(),
    loadRemotiveSnapshot(signal),
  ]);

  const general = generalResult.status === 'fulfilled' ? generalResult.value : null;
  const snapshot = remotiveResult.status === 'fulfilled' ? remotiveResult.value : null;
  const apiItems = general?.items || [];
  const remoteApiItems = apiItems.filter(item => item.source === 'Remotive');
  const apiSnapshotAt = general?.remotive_snapshot_retrieved_at || '';
  // A timestamp without usable listings is not a successful source response.
  const useBrowserSnapshot = snapshot && (!remoteApiItems.length || !apiSnapshotAt
    || (Date.parse(snapshot.retrieved_at) || 0) > (Date.parse(apiSnapshotAt) || 0));
  const remoteItems = useBrowserSnapshot ? snapshot.items : remoteApiItems;
  if (!general && !snapshot) {
    throw new Error('General career listings are unavailable.');
  }

  const failedSources = new Set(general?.failed_sources || []);
  if (!general) failedSources.add('General listings');
  if (remoteItems.length) failedSources.delete('Remotive');
  else failedSources.add('Remotive');
  const items = deduplicateCareerItems([...apiItems.filter(item => item.source !== 'Remotive'), ...remoteItems]);
  const snapshotRetrievedAt = useBrowserSnapshot ? snapshot.retrieved_at : (apiSnapshotAt || snapshot?.retrieved_at || '');
  const snapshotAgeHours = remotiveSnapshotAgeHours(snapshotRetrievedAt);

  return {
    ...(general || {}),
    source: general?.source || 'Remotive',
    retrieved_at: [general?.retrieved_at, snapshot?.retrieved_at].filter(Boolean).sort().at(-1) || '',
    remotive_attribution_url: REMOTIVE_ATTRIBUTION_URL,
    remotive_provider_delay_hours: 24,
    remotive_snapshot_retrieved_at: snapshotRetrievedAt || null,
    remotive_snapshot_age_hours: snapshotAgeHours,
    remotive_snapshot_is_stale: snapshotAgeHours !== null && snapshotAgeHours > 48,
    failed_sources: [...failedSources],
    items,
  };
}

export function filterCareerListings(items, query) {
  const terms = searchTerms(query);
  if (!terms.length) return [];
  const requiredMatches = terms.length === 1 ? 1 : terms.length === 2 ? 2 : Math.ceil(terms.length * 0.6);
  return items.filter(item => {
    const metadata = [item.title, item.organization, item.country].join(' ').toLowerCase();
    const searchable = [metadata, item.description].join(' ').toLowerCase();
    const metadataMatches = terms.filter(term => termMatches(metadata, term)).length;
    const totalMatches = terms.filter(term => termMatches(searchable, term)).length;
    return metadataMatches >= requiredMatches || totalMatches >= requiredMatches;
  });
}

/** Listings are in English, so a Greek search is matched by its English words. */
export function careerSearchQuery(query) {
  const clean = String(query || '').trim().slice(0, 180);
  const folded = clean.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  // "διδακτορικό" names the kind of role, not a research topic.
  const role = /μεταδιδακτορ|metadidaktor/.test(folded) ? 'postdoctoral' : /διδακτορ|didaktor/.test(folded) ? 'phd' : '';
  const rest = folded.replace(/\S*(?:διδακτορ|didaktor)\S*|(?:^|\s)(?:θεση|θεσεις|εργασια|εργασιας|δουλεια|δουλειες)(?=\s|$)/g, ' ').trim();
  const topic = rest ? englishTopic(rest) : '';
  if (topic) return [role, topic].filter(Boolean).join(' ');
  return role ? [role, /\p{Script=Greek}/u.test(rest) ? '' : rest].filter(Boolean).join(' ') : clean;
}

/** When nothing matches every word, the listings that share most of them. */
export function relatedCareerListings(items, query, limit = 12) {
  const terms = searchTerms(query);
  if (terms.length < 2) return [];
  return deduplicateCareerItems(items).map(item => ({ item, score: terms.filter(term => termMatches(item.title, term)).length * 2 + terms.filter(term => termMatches(item.description, term)).length }))
    .filter(({ score }) => score > 1).sort((a, b) => b.score - a.score).slice(0, limit).map(({ item }) => item);
}

export function broaderCareerSearchTerm(query) {
  const terms = searchTerms(query);
  return terms.length > 1 ? terms[0] : '';
}

export function combineCareerSearchResults(researchItems, generalItems, query) {
  return deduplicateCareerItems(filterCareerListings([
    ...(Array.isArray(researchItems) ? researchItems : []),
    ...(Array.isArray(generalItems) ? generalItems : []),
  ], query));
}

export { filterCareerItemsByRegion };

const WORD_PATTERN = /[\p{L}\p{N}]+/gu;

export const UNIVERSAL_SEARCH_TYPES = [
  { type: 'SavedPaper', source: 'SavedPaper', label: 'Papers', repository: 'SavedPaper', route: '/library', fields: ['title', 'authors', 'summary', 'year', 'source', 'collection', 'tags'] },
  { type: 'SavedResearcher', label: 'Researchers', repository: 'SavedResearcher', route: '/researchers', fields: ['name', 'institution', 'research_areas', 'bio', 'tags'] },
  { type: 'SavedOpportunity', label: 'Opportunities', repository: 'SavedOpportunity', route: '/opportunities', fields: ['title', 'type', 'description', 'deadline', 'source', 'tags'] },
  { type: 'Project', source: 'Project', label: 'Projects', repository: 'Project', route: '/projects', fields: ['title', 'goal', 'description', 'notes', 'milestones', 'tasks', 'tags'] },
  { type: 'Idea', source: 'Idea', label: 'Ideas', repository: 'Idea', route: '/ideas', fields: ['title', 'description', 'tags', 'category', 'eyra_notes'] },
  { type: 'Note', source: 'Note', label: 'Notes', repository: 'Note', route: '/notes', fields: ['title', 'content', 'tags'] },
  { type: 'Meeting', label: 'Meetings', repository: 'Meeting', route: '/meetings', fields: ['title', 'agenda', 'notes', 'action_items', 'decisions', 'participants'] },
  { type: 'Event', source: 'CalendarEvent', label: 'Events', repository: 'CalendarEvent', route: '/calendar', fields: ['title', 'description', 'location', 'type', 'notes'] },
  { type: 'Review', label: 'Reviews', repository: 'Review', route: '/literature-review', fields: ['title', 'topic', 'content', 'notes', 'description'] },
  { type: 'Deck', source: 'FlashcardDeck', label: 'Decks', repository: 'FlashcardDeck', route: '/flashcards', fields: ['title', 'description', 'subject', 'tags', 'cards'] },
  { type: 'Flashcard', label: 'Flashcards', repository: 'Flashcard', route: '/flashcards', fields: ['front', 'back', 'tags'] },
  { type: 'Goal', source: 'LifeGoal', label: 'Goals', repository: 'LifeGoal', route: '/life/goals', fields: ['title', 'description', 'notes', 'milestones', 'tags'] },
  { type: 'TimeEntry', label: 'Time entries', repository: 'TimeEntry', route: '/time-tracker', fields: ['label', 'notes', 'project_title'] },
  // Searched on the server only.
  { type: 'File', source: 'EyloFile', label: 'Files', route: '/files', fields: ['name', 'description'] },
  { type: 'Task', source: 'LifeTask', label: 'Tasks', route: '/life', fields: ['title', 'description'] },
  { type: 'Course', source: 'LearningCourse', label: 'Courses', route: '/learn', fields: ['title', 'description'] },
  { type: 'Lesson', source: 'LearningLesson', label: 'Lessons', route: '/learn', fields: ['title', 'content'] },
  { type: 'MonitoringDiscovery', label: 'Discoveries', repository: 'MonitoringDiscovery', route: '/foryou', fields: ['title', 'summary', 'priority', 'source', 'description', 'tags'] },
];

export function normalizeUniversalText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase();
}

export function tokenizeUniversal(value) {
  return normalizeUniversalText(value).match(WORD_PATTERN) || [];
}

function flatten(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(flatten).join(' ');
  if (typeof value === 'object') return Object.values(value).map(flatten).join(' ');
  return String(value);
}

export function searchableText(record, config) {
  const fields = config?.fields || Object.keys(record || {});
  return fields.map(field => flatten(record?.[field])).join(' ').trim();
}

function editDistance(left, right) {
  if (left === right) return 0;
  if (!left || !right) return Math.max(left.length, right.length);
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    let diagonal = previous[0];
    previous[0] = row;
    for (let column = 1; column <= right.length; column += 1) {
      const saved = previous[column];
      previous[column] = Math.min(
        previous[column] + 1,
        previous[column - 1] + 1,
        diagonal + (left[row - 1] === right[column - 1] ? 0 : 1),
      );
      diagonal = saved;
    }
  }
  return previous[right.length];
}

function tokenMatches(token, words) {
  return words.some(word => word.includes(token)
    || word.startsWith(token)
    || (token.length >= 5 && Math.abs(word.length - token.length) <= 1 && editDistance(token, word) <= 1));
}

function dateBoost(record) {
  const value = record?.updated_date || record?.updated_at || record?.created_date || record?.created_at;
  const timestamp = Date.parse(value || '');
  if (!Number.isFinite(timestamp)) return 0;
  const ageDays = Math.max(0, (Date.now() - timestamp) / 86400000);
  return Math.max(0, 4 - ageDays / 90);
}

export function scoreUniversalRecord(record, query, config) {
  const tokens = tokenizeUniversal(query);
  if (!tokens.length) return 0;
  const title = normalizeUniversalText(record?.title || record?.name || record?.front || '');
  const tags = normalizeUniversalText(flatten(record?.tags || record?.collection || record?.category || ''));
  const body = normalizeUniversalText(searchableText(record, config));
  const words = tokenizeUniversal(body);
  if (!tokens.every(token => tokenMatches(token, words))) return -1;

  const phrase = normalizeUniversalText(query).trim();
  let score = 0;
  if (title === phrase) score += 1000;
  else if (title.startsWith(phrase)) score += 850;
  else if (title.includes(phrase)) score += 700;
  else if (tokens.every(token => tokenMatches(token, tokenizeUniversal(title)))) score += 560;
  if (tokens.every(token => tokenMatches(token, tokenizeUniversal(tags)))) score += 240;
  const bodyWithoutTitle = `${tags} ${body.replace(title, '')}`;
  score += tokens.filter(token => tokenMatches(token, tokenizeUniversal(bodyWithoutTitle))).length * 45;
  score += dateBoost(record);
  if (record?.pinned === true) score += 18;
  return score;
}

export function resultHref(result) {
  const id = encodeURIComponent(result?.id || '');
  const named = encodeURIComponent(String(result?.title || result?.name || '').slice(0, 200));
  switch (result?.type) {
    case 'Project': return `/projects/${id}`;
    case 'SavedPaper': case 'Note': case 'Idea': case 'Event': case 'Deck': case 'Goal': return `${result.route}?focus=${id}`;
    // These pages have no link to one record, so they open filtered to its name.
    case 'SavedResearcher': case 'SavedOpportunity': case 'Meeting': return named ? `${result.route}?q=${named}` : result.route;
    default: return result?.route || '/workspace/search';
  }
}

export function makeUniversalResult(record, config, query = '') {
  const score = scoreUniversalRecord(record, query, config);
  return {
    ...record,
    id: String(record?.id ?? `${config.type}-${record?.title || record?.name || Math.random()}`),
    type: config.type,
    label: config.label,
    route: resultHref({ ...record, type: config.type, route: config.route }),
    score,
    searchable: searchableText(record, config),
  };
}

export function searchUniversalRecords(records, query) {
  const term = String(query || '').trim();
  if (term.length < 2) return [];
  const seen = new Set();
  return records
    .map(item => makeUniversalResult(item.record, item.config, term))
    .filter(item => item.score >= 0)
    .filter(item => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    })
    .sort((left, right) => right.score - left.score || left.label.localeCompare(right.label) || left.id.localeCompare(right.id));
}

/** Adds what the server found and the recent records did not hold. */
export function mergeServerResults(results, pages) {
  const known = new Set(results.map(result => `${result.type}:${result.id}`));
  const added = Object.entries(pages || {}).flatMap(([source, page]) => {
    const config = UNIVERSAL_SEARCH_TYPES.find(item => item.source === source);
    return config ? page.items.map(item => ({ id: item.recordId, type: config.type, label: config.label, title: item.title, summary: item.snippet, route: item.href, score: 0 })) : [];
  }).filter(item => {
    const key = `${item.type}:${item.id}`;
    return !known.has(key) && known.add(key);
  });
  return [...results, ...added];
}

export function groupUniversalResults(results, configs = UNIVERSAL_SEARCH_TYPES) {
  return configs.map(config => ({
    ...config,
    results: results.filter(result => result.type === config.type),
    count: results.filter(result => result.type === config.type).length,
  })).filter(group => group.count > 0);
}

// Backwards-compatible server-search contract. The private page now uses the
// local index above, while older RPC consumers and their pagination tests keep
// the same validated response shape.
const LEGACY_SOURCE_CONFIG = Object.freeze({
  Project: { label: 'Projects', href: item => `/projects/${encodeURIComponent(item.id)}`, fields: ['title', 'description'] },
  Note: { label: 'Notes', href: item => `/notes?focus=${encodeURIComponent(item.id)}`, fields: ['title', 'content'] },
  LifeTask: { label: 'Tasks and study plan', href: item => `/life?focus=${encodeURIComponent(item.id)}`, fields: ['title', 'description', 'course', 'syllabus_item'] },
  LifeGoal: { label: 'Goals', href: item => `/life/goals?focus=${encodeURIComponent(item.id)}`, fields: ['title', 'description'] },
  FlashcardDeck: { label: 'Flashcards', href: item => `/flashcards?focus=${encodeURIComponent(item.id)}`, fields: ['title', 'description', 'course'] },
  LearningCourse: { label: 'Learning courses', href: item => `/learn?course=${encodeURIComponent(item.id)}`, fields: ['title', 'subject', 'description'] },
  LearningLesson: { label: 'Learning lessons', href: item => `/learn?course=${encodeURIComponent(item.course_id)}&lesson=${encodeURIComponent(item.id)}`, fields: ['title', 'objective', 'content'] },
  CalendarEvent: { label: 'Calendar', href: item => `/calendar?focus=${encodeURIComponent(item.id)}`, fields: ['title', 'description', 'project_title'] },
  SavedPaper: { label: 'Saved research', href: item => `/library?focus=${encodeURIComponent(item.id)}`, fields: ['title', 'abstract', 'authors', 'doi'] },
  Idea: { label: 'Ideas', href: item => `/ideas?focus=${encodeURIComponent(item.id)}`, fields: ['title', 'description', 'content'] },
  EyloFile: { label: 'EYLO Files', href: item => `/files?focus=${encodeURIComponent(item.id)}`, fields: ['name', 'description'] },
});

export const UNIVERSAL_SEARCH_PAGE_SIZE = 20;
export const UNIVERSAL_SEARCH_SOURCES = Object.freeze(Object.keys(LEGACY_SOURCE_CONFIG));

export function normalizeSearchPage(payload, source, requested = null) {
  if (!Object.hasOwn(LEGACY_SOURCE_CONFIG, source) || !payload || typeof payload !== 'object' || Array.isArray(payload) || !Array.isArray(payload.items)) throw Object.assign(new Error('The search service returned an invalid response.'), { code: 'SEARCH_RESPONSE_INVALID' });
  const { total, page, page_size: pageSize } = payload;
  if (!Number.isSafeInteger(total) || total < 0 || !Number.isSafeInteger(page) || page < 1 || page > 10000 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50 || payload.items.length > Math.min(pageSize, Math.max(0, total - (page - 1) * pageSize)) || (requested && (page !== requested.page || pageSize !== requested.pageSize))) throw Object.assign(new Error('The search service returned invalid pagination metadata.'), { code: 'SEARCH_RESPONSE_INVALID' });
  const seen = new Set();
  const validId = value => typeof value === 'string' && value.trim().length > 0 && value === value.trim();
  const items = payload.items.map(row => {
    if (!row || !validId(row.id) || seen.has(row.id) || typeof row.title !== 'string' || (source === 'LearningLesson' && !validId(row.course_id))) throw Object.assign(new Error('The search service returned an invalid record.'), { code: 'SEARCH_RESPONSE_INVALID' });
    seen.add(row.id);
    return { id: `${source}:${row.id}`, recordId: row.id, source, sourceLabel: LEGACY_SOURCE_CONFIG[source].label, title: row.title.slice(0, 240), snippet: typeof row.snippet === 'string' ? row.snippet.slice(0, 500) : '', ...(typeof row.course_id === 'string' ? { courseId: row.course_id } : {}), updatedDate: typeof row.updated_date === 'string' ? row.updated_date : null, score: typeof row.score === 'number' && Number.isFinite(row.score) ? row.score : null, href: LEGACY_SOURCE_CONFIG[source].href({ id: row.id, area: row.area, course_id: row.course_id }) };
  });
  return { items, total, page, pageSize, pages: Math.max(1, Math.min(10000, Math.ceil(total / pageSize))) };
}

export async function searchSourcePage({ rpc, source, query, page = 1, pageSize = UNIVERSAL_SEARCH_PAGE_SIZE, signal }) {
  if (!UNIVERSAL_SEARCH_SOURCES.includes(source)) throw Object.assign(new Error('This search source is not supported.'), { code: 'SEARCH_SOURCE_INVALID' });
  const term = String(query || '').trim();
  if (term.length < 2 || term.length > 200) throw Object.assign(new Error('Search must be between 2 and 200 characters.'), { code: 'SEARCH_QUERY_INVALID' });
  const requestedPage = Math.max(1, Math.min(10000, Math.floor(Number(page) || 1)));
  const requestedSize = Math.max(1, Math.min(50, Math.floor(Number(pageSize) || UNIVERSAL_SEARCH_PAGE_SIZE)));
  const rpcName = source === 'EyloFile' ? 'search_private_files' : source === 'LearningCourse' || source === 'LearningLesson' ? 'search_learning_records' : 'search_workspace_records';
  const args = { p_source: source, p_query: term, p_page: requestedPage, p_page_size: requestedSize };
  if (source === 'EyloFile') delete args.p_source;
  const { data, error } = await rpc(rpcName, args, signal);
  if (error) throw Object.assign(new Error(error.message || 'Workspace search failed.'), { code: error.code || 'SEARCH_FAILED' });
  return normalizeSearchPage(data, source, { page: requestedPage, pageSize: requestedSize });
}

function legacyValuesFor(item, fields) {
  return fields.flatMap(field => { const value = item?.[field]; if (Array.isArray(value)) return value.map(entry => typeof entry === 'string' ? entry : entry?.name || '').filter(Boolean); return typeof value === 'string' || typeof value === 'number' ? [String(value)] : []; });
}

export function searchWorkspaceRecords(collections, query, sourceFilter = 'all') {
  const term = String(query || '').trim().toLocaleLowerCase();
  if (term.length < 2) return [];
  const results = [];
  for (const [source, records] of Object.entries(collections || {})) {
    const config = LEGACY_SOURCE_CONFIG[source];
    if (!config || (sourceFilter !== 'all' && sourceFilter !== source)) continue;
    for (const item of Array.isArray(records) ? records : []) {
      const values = legacyValuesFor(item, config.fields); const haystack = values.join(' ').toLocaleLowerCase();
      if (!haystack.includes(term)) continue;
      const title = String(item.title || item.name || 'Untitled record'); const titleLower = title.toLocaleLowerCase(); const matchingText = values.find(value => value.toLocaleLowerCase().includes(term)) || ''; const matchIndex = matchingText.toLocaleLowerCase().indexOf(term);
      results.push({ id: `${source}:${item.id}`, recordId: item.id, source, sourceLabel: config.label, title, href: config.href(item), snippet: matchingText ? matchingText.slice(Math.max(0, matchIndex - 60), Math.min(matchingText.length, matchIndex + term.length + 120)).trim() : '', score: (titleLower === term ? 4 : 0) + (titleLower.includes(term) ? 2 : 0) });
    }
  }
  return results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
}

export function paginateSearchResults(results, page = 1, pageSize = 20) {
  const size = Math.max(1, Math.min(100, Math.floor(Number(pageSize) || 20))); const total = results.length; const pages = Math.max(1, Math.ceil(total / size)); const currentPage = Math.max(1, Math.min(pages, Math.floor(Number(page) || 1))); const start = (currentPage - 1) * size;
  return { items: results.slice(start, start + size), total, page: currentPage, pageSize: size, pages };
}

export function hasSearchResultPages(sourcePages, eligibleSources) {
  return eligibleSources.some(source => { const page = sourcePages[source]; return Boolean(page && (page.total > 0 || page.page > 1)); });
}


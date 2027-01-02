import { authorSearchParams } from './author-name-search.mjs';
import { fetchScholarlyWithDeadline as fetchWithTimeout } from './scholarly-fetch-deadline.mjs';
import { normalizeDoi } from './citation-verification.mjs';
import { apiUrl } from './api-url.js';
import { englishTopic } from './eyra-retrieval-plan.mjs';
import { buildScholarlyQuery, topicWords } from './scholarly-query.mjs';
import { discoveryGatewayError } from './discovery-gateway-error.mjs';
// EYRA Discovery Engine — Real Data Sources
// OpenAlex, arXiv, Crossref, Europe PMC

import { httpStatusFromError } from './discovery-source-status.js';
import { parseArxivFeed } from './arxiv-feed.js';
import { markPossiblePublicationVersions, mergeScholarlyRecords } from './scholarly-record-identity.mjs';

const OPENALEX_BASE = 'https://api.openalex.org';
const RESEARCH_CONTACT_EMAIL = String(import.meta.env?.VITE_RESEARCH_CONTACT_EMAIL || '').trim();
const OPENALEX_CONTACT = RESEARCH_CONTACT_EMAIL ? `&mailto=${encodeURIComponent(RESEARCH_CONTACT_EMAIL)}` : '';
function emptyOrThrow(error, options = {}) {
  if (options.throwOnError) throw error;
  return [];
}

function isIndividualResearcherName(value) {
  const name = String(value || '').replace(/\s+/g, ' ').trim();
  if (!name || name.split(' ').length > 7) return false;
  return !/\b(?:network|committee|subcommittee|consortium|collaboration|association|society|foundation|task force|working group|initiative|programme|program|project|center|centre|institute|university|department|laboratory|research group|services?|partnerships?|platform|alliance|council|agency|ministry|federation|union|group|team|hub|forum|observatory|college|school|hospital|clinic|company|publishers?|publishing|press|ltd|inc|gmbh|ieee|acm|in|and|for|of|the)\b/i.test(name);
}

// Some indexes carry publication dates in the future; a "new" paper must already be out.
const recentWorksFilter = since => `from_publication_date:${since},to_publication_date:${new Date().toISOString().slice(0, 10)}`;

const nameWords = value => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || [];

// The author index also matches topic words against odd or alternative names, so
// "CRISPR" returned a consortium record. A person belongs in a name search only
// when their own full name carries a word of it. Other scripts cannot be compared.
function nameMatchesQuery(name, query) {
  const words = nameWords(query);
  if (words.some(word => /[^\u0000-\u024f]/.test(word))) return true;
  const own = new Set(nameWords(name));
  return String(name).trim().includes(' ') && words.some(word => own.has(word));
}

/** Institutions whose name matches, then those whose authors wrote the matching papers. */
export function combineInstitutions(byName, people, limit = 6) {
  const fromPapers = Array.isArray(people?.institutions) ? people.institutions : [];
  return [...byName, ...fromPapers.filter(item => !byName.some(known => known.id === item.id))].slice(0, limit);
}

function normalizeOrcid(value) {
  const identifier = String(value || '').trim().replace(/^https?:\/\/orcid\.org\//i, '');
  return /^\d{4}-\d{4}-\d{4}-[\dX]{4}$/i.test(identifier) ? identifier.toUpperCase() : '';
}

function proxyUrl(provider, query, limit, sort = 'relevance', page = 1, country = '', baseUrl = '', cursor = '', since = '') {
  const params = new URLSearchParams({
    provider,
    q: query,
    limit: String(limit),
    sort,
  });
  if (['openalex_authors', 'openalex_works', 'arxiv', 'crossref', 'semantic_scholar'].includes(provider)) {
    params.set('page', String(page));
    if (provider === 'openalex_authors' && country) params.set('country', country);
  }
  if (provider === 'europe_pmc' && cursor) params.set('cursor', cursor);
  if (provider === 'openalex_works' && since) params.set('since', since);
  const path = `/api/discovery?${params}`;
  return baseUrl ? new URL(path, baseUrl).toString() : path;
}

async function fetchResearchSource(provider, query, limit, sort, directUrl, options = {}) {
  // Vite serves the same /api handlers. Pages uses the canonical Vercel API.
  const staticPagesHost = import.meta.env?.BASE_URL === '/eyloai/';
  const browser = typeof window !== 'undefined';
  const configuredProxyBase = browser ? '' : String(options.proxyBaseUrl || '').trim();
  const proxyBaseUrl = browser
    ? (!staticPagesHost ? '' : new URL(apiUrl('/api/discovery')).origin)
    : configuredProxyBase ? new URL(configuredProxyBase).origin : '';

  if (browser || proxyBaseUrl) {
      const response = await fetchWithTimeout(proxyUrl(
        provider,
        query,
        limit,
        sort,
        options.page || 1,
        options.country || '',
        proxyBaseUrl,
        options.cursor || '',
        options.since || '',
      ), options);
      if (!response.ok) {
        const gatewayError = await discoveryGatewayError(response);
        if (gatewayError.code) throw gatewayError;
        // Keep each provider's existing HTTP error contract for upstream errors.
      }
      return response;
  }

  // Non-browser diagnostics only. A failed gateway is never retried directly.
  return fetchWithTimeout(directUrl, options);
}

function reconstructAbstract(inverted) {
  if (!inverted) return '';
  const words = [];
  Object.entries(inverted).forEach(([word, positions]) => {
    positions.forEach(pos => { words[pos] = word; });
  });
  return words.filter(Boolean).join(' ');
}

// Relevance + recency + citation composite score
function scoreWork(w) {
  const now = new Date().getFullYear();
  const age = now - (w.publication_year || 2000);
  const recencyScore = Math.max(0, 10 - age * 0.5); // newer = higher
  const citationScore = Math.min(Math.log10((w.cited_by_count || 0) + 1) * 10, 40);
  const relevanceScore = (w.relevance_score || 0.5) * 50;
  return recencyScore + citationScore + relevanceScore;
}

const OPENALEX_PUBLICATION_TYPES = new Set([
  'article', 'book', 'book-chapter', 'conference-paper', 'dissertation',
  'book-review', 'conference-abstract', 'data-paper', 'software-paper',
  'letter', 'preprint', 'reference-entry', 'report', 'review', 'standard',
]);

function isScholarlyOpenAlexWork(work) {
  const type = String(work?.type || '').trim().toLowerCase();
  const hasNamedAuthor = Array.isArray(work?.authorships)
    && work.authorships.some(authorship => String(authorship?.author?.display_name || '').trim());
  return Boolean(work?.title && String(work.title).trim() && OPENALEX_PUBLICATION_TYPES.has(type) && hasNamedAuthor);
}

const openAlexPaper = w => ({
  id: w.id,
  doi: w.doi ? w.doi.replace('https://doi.org/', '') : '',
  pmcid: String(w.pmcid || w.ids?.pmcid || w.ids?.pmc || '').match(/PMC\d+/i)?.[0]?.toUpperCase() || '',
  title: w.title || 'Untitled',
  authors: (w.authorships || []).slice(0, 4).map(a => a.author?.display_name).filter(Boolean).join(', '),
  ...(w.authorships?.[0]?.institutions?.[0]?.ror ? { lead_institution: { name: String(w.authorships[0].institutions[0].display_name || '').slice(0, 180), ror: w.authorships[0].institutions[0].ror } } : {}),
  author_ids: (w.authorships || []).map(a => a.author?.id).filter(Boolean),
  authorships: (w.authorships || []).slice(0, 50).flatMap(authorship => {
    const authorId = String(authorship.author?.id || '');
    if (!/^https:\/\/openalex\.org\/A\d+$/i.test(authorId)) return [];
    return [{
      author_id: authorId,
      author_name: String(authorship.author?.display_name || '').slice(0, 180),
      institutions: (authorship.institutions || []).slice(0, 3).flatMap(institution => {
        const id = String(institution.id || '');
        return /^https:\/\/openalex\.org\/I\d+$/i.test(id)
          ? [{ id, name: String(institution.display_name || '').slice(0, 180) }]
          : [];
      }),
    }];
  }),
  openalex_topics: (w.topics || []).slice(0, 8).flatMap(topic => {
    const id = String(topic.id || '');
    return /^https:\/\/openalex\.org\/T\d+$/i.test(id)
      ? [{ id, name: String(topic.display_name || '').slice(0, 180) }]
      : [];
  }),
  referenced_work_ids: (w.referenced_works || []).slice(0, 50).filter(id => /^https:\/\/openalex\.org\/W\d+$/i.test(String(id))),
  year: w.publication_year,
  ...(w.is_retracted === true ? { is_retracted: true, publication_status: 'retracted' } : {}),
  summary: w.abstract_inverted_index
    ? reconstructAbstract(w.abstract_inverted_index).slice(0, 12_000)
    : '',
  url: w.doi ? `https://doi.org/${w.doi.replace('https://doi.org/', '')}` : w.id,
  source: w.primary_location?.source?.display_name || 'OpenAlex',
  cited_by_count: w.cited_by_count || 0,
  open_access: !!w.open_access?.is_oa,
  type: w.type,
  relevance_score: w.relevance_score || 0,
  _score: scoreWork(w),
});

const workNumber = value => String(value || '').match(/^(?:https:\/\/openalex\.org\/)?(W\d{1,12})$/i)?.[1]?.toUpperCase() || '';

/**
 * The papers a work cites, the papers that cite it, or related ones, from OpenAlex.
 * @param {{doi?: string, id?: string, openalex_id?: string}} paper
 * @param {string} link
 * @param {{limit?: number, page?: number, signal?: AbortSignal}} [options]
 */
export async function fetchConnectedPapers(paper, link, { limit = 20, page = 1, signal } = {}) {
  const request = async (work, kind, size, at) => {
    const params = new URLSearchParams({ provider: 'openalex_works', work, link: kind, limit: String(size), page: String(at) });
    const response = await fetchWithTimeout(apiUrl(`/api/discovery?${params}`), { signal });
    if (!response.ok) {
      const failure = await discoveryGatewayError(response);
      throw failure.code ? failure : new Error('The citation index is unavailable. Please try again.');
    }
    return response.json();
  };
  let work = workNumber(paper?.openalex_id) || workNumber(paper?.id);
  if (!work) {
    const doi = normalizeDoi(paper?.doi);
    if (!doi) throw new Error('This record has no DOI or OpenAlex identifier, so its citations cannot be looked up.');
    work = workNumber((await request(doi, 'self', 1, 1)).results?.[0]?.id);
    if (!work) throw new Error('OpenAlex has no record for this DOI.');
  }
  const data = await request(work, link, limit, page);
  const records = Array.isArray(data.results) ? data.results : [];
  const total = Number(data.meta?.count);
  return {
    work,
    papers: records.filter(isScholarlyOpenAlexWork).map(openAlexPaper),
    total: Number.isInteger(total) ? total : null,
    hasMore: Number.isInteger(total) ? page * limit < total : records.length === limit,
  };
}

export async function searchOpenAlexWorks(query, limit = 10, sort = 'relevance', strictOptions = {}) {
  try {
    const sortValue = sort === 'recent' ? 'publication_date:desc' : 'relevance_score:desc';
    const dateFilter = strictOptions.since ? recentWorksFilter(strictOptions.since)
      : sort === 'recent' ? `to_publication_date:${new Date().toISOString().slice(0, 10)}` : '';
    const directUrl = `${OPENALEX_BASE}/works?search=${encodeURIComponent(query)}&per_page=${limit}&page=${strictOptions.page || 1}&sort=${sortValue}${dateFilter ? `&filter=${dateFilter}` : ''}${OPENALEX_CONTACT}`;
    const res = await fetchResearchSource('openalex_works', query, limit, sort, directUrl, strictOptions);
    if (!res.ok) throw new Error(`OpenAlex request failed: ${res.status}`);
    const data = await res.json();
    return (data.results || []).filter(isScholarlyOpenAlexWork).map(openAlexPaper);
  } catch (error) {
    return emptyOrThrow(error, strictOptions);
  }
}

export async function searchOpenAlexAuthors(query, limit = 8, strictOptions = {}) {
  try {
    const page = Math.min(200, Math.max(1, Number(strictOptions.page) || 1));
    const country = /^[A-Z]{2}$/.test(String(strictOptions.country || '').toUpperCase()) ? String(strictOptions.country).toUpperCase() : '';
    const directUrl = `${OPENALEX_BASE}/authors?${new URLSearchParams(authorSearchParams(query, country))}&per_page=${limit}&page=${page}&sort=relevance_score:desc${OPENALEX_CONTACT}`;
    const res = await fetchResearchSource('openalex_authors', query, limit, 'relevance', directUrl, { ...strictOptions, page, country });
    if (!res.ok) throw new Error(`OpenAlex author request failed: ${res.status}`);
    const data = await res.json();
    const authors = (data.results || []).filter(a => isIndividualResearcherName(a.display_name) && nameMatchesQuery(a.display_name, query)).map(a => ({
      id: a.id,
      name: a.display_name,
      // An absent OpenAlex affiliation is unknown, not proof of independence.
      institution: a.last_known_institutions?.[0]?.display_name || 'Affiliation not available',
      affiliation_verified: Boolean(a.last_known_institutions?.[0]?.display_name),
      institution_ror: a.last_known_institutions?.[0]?.ror || '',
      // OpenAlex does not establish academic rank or PhD enrolment.
      academic_role: null,
      academic_role_verified: false,
      profile_photo_url: null,
      photo_status: 'unavailable',
      data_source: 'OpenAlex',
      country: a.last_known_institutions?.[0]?.country_code || '',
      // Current OpenAlex records provide publication-derived topics; x_concepts is legacy.
      research_areas: (a.topics?.length ? a.topics.map(t => t.display_name || t.subfield?.display_name).filter(Boolean) : (a.x_concepts || []).map(c => c.display_name)).slice(0, 5).join(', '),
      research_topics_source: a.topics?.length ? 'OpenAlex publication topics' : 'OpenAlex legacy concepts',
      openalex_topics: (a.topics || []).slice(0, 8).flatMap(topic => {
        const id = String(topic.id || '');
        return /^https:\/\/openalex\.org\/T\d+$/i.test(id)
          ? [{ id, name: String(topic.display_name || '').slice(0, 180) }]
          : [];
      }),
      orcid: normalizeOrcid(a.ids?.orcid),
      biography: [
        a.works_count ? `OpenAlex indexes ${a.works_count} works for this author.` : '',
        a.last_known_institutions?.[0]?.display_name ? `Indexed affiliation: ${a.last_known_institutions[0].display_name}.` : '',
        a.topics?.length ? `Topics derived from indexed publications include ${a.topics.slice(0, 3).map(topic => topic.display_name).filter(Boolean).join(', ')}.` : '',
      ].filter(Boolean).join(' '),
      works_count: a.works_count || 0,
      citation_count: a.cited_by_count || 0,
      profile_url: `https://openalex.org/authors/${a.id?.split('/').pop()}`,
      openalex_id: a.id,
      // h-index proxy: not in API but we show works/citations
    }));
    // OpenAlex's author search may return no rows for multiword research topics
    // even when its works index has matching papers. Recover real people from
    // those papers' authorship records instead of returning an empty list.
    if (!authors.length && strictOptions.publicationFallback !== false) return searchResearchPeopleByPublications(query, limit, strictOptions);
    return authors;
  } catch (error) {
    return emptyOrThrow(error, strictOptions);
  }
}

// Find named people from real scholarly authorships when an OpenAlex author-name
// search does not surface candidates for a subject such as "PhD in robotics".
// Publication authorship is not proof of professor rank or supervisor availability.
export async function searchResearchPeopleByPublications(question, limit = 25, strictOptions = {}) {
  const query = englishTopic(question) || question;
  try {
    const includeAllAuthors = strictOptions.includeAllAuthors === true;
    const topic = String(query || '').replace(/\bph\.?d\.?(?=\W|$)|\bdoctorate\b|\bdoctoral\b|\bin\b/gi, ' ').replace(/\s+/g, ' ').trim() || String(query || '').trim();
    const requestedCountry = String(strictOptions.country || '').trim().toUpperCase();
    const countryFilter = /^[A-Z]{2}$/.test(requestedCountry) ? requestedCountry : '';
    const page = Math.min(200, Math.max(1, Number(strictOptions.page) || 1));
    const directUrl = `${OPENALEX_BASE}/works?search=${encodeURIComponent(topic)}&per_page=25&page=${page}&sort=relevance_score:desc${OPENALEX_CONTACT}`;
    // Preserve the configured discovery gateway, including quota and error
    // attribution, for every page rather than bypassing it after page one.
    const response = await fetchResearchSource('openalex_works', topic, 25, 'relevance', directUrl, { ...strictOptions, page });
    if (!response.ok) throw new Error(`OpenAlex publication search failed: ${response.status}`);
    const payload = await response.json();
    const people = new Map();
    const works = payload.results || [];
    const paperInstitutions = new Map();
    for (const work of works) {
      const counted = new Set();
      for (const institution of (work.authorships || []).flatMap(authorship => authorship.institutions || [])) {
        const id = String(institution?.id || '');
        if (!/^https:\/\/openalex\.org\/I\d+$/.test(id) || !institution.display_name || counted.has(id)) continue;
        if (countryFilter && String(institution.country_code || '').toUpperCase() !== countryFilter) continue;
        counted.add(id);
        const known = paperInstitutions.get(id);
        if (known) { known.matching_works += 1; continue; }
        paperInstitutions.set(id, {
          id, name: institution.display_name, type: institution.type || 'institution', country: String(institution.country_code || '').toUpperCase(),
          works_count: null, cited_by_count: null, matching_works: 1, ror: institution.ror || '', image_url: '',
          url: `https://openalex.org/institutions/${id.split('/').pop()}`,
        });
      }
    }
    // First and last authors lead a study. Taking them first spreads a short list
    // over many papers instead of filling it from the first long author list.
    const leads = authorships => authorships.filter((_, index) => index === 0 || index === authorships.length - 1);
    // The papers on this topic that list each person, so a result can say why it is here.
    const topicPapers = new Map();
    for (const work of works) for (const id of new Set((work.authorships || []).map(item => String(item.author?.id || '')))) {
      if (id) topicPapers.set(id, [...(topicPapers.get(id) || []), { title: String(work.title || '').slice(0, 300), year: work.publication_year || null, url: work.doi || work.id || '' }]);
    }
    const passes = includeAllAuthors ? [works] : [works.map(work => ({ authorships: leads(work.authorships || []) })), works];
    for (const work of passes.flat()) {
      for (const authorship of work.authorships || []) {
        const author = authorship.author || {};
        const id = String(author.id || '');
        if (!/^https:\/\/openalex\.org\/A\d+$/.test(id) || !isIndividualResearcherName(author.display_name)) continue;
        // A publication author can have multiple affiliations. A requested
        // country may match a later institution, not only the first one.
        const institutions = Array.isArray(authorship.institutions) ? authorship.institutions : [];
        const institution = countryFilter
          ? institutions.find(item => String(item?.country_code || '').toUpperCase() === countryFilter)
          : institutions[0];
        if (countryFilter && !institution) continue;
        const country = String(institution?.country_code || '').toUpperCase();
        if (people.has(id)) continue;
        people.set(id, {
          id, openalex_id: id, name: author.display_name,
          institution: institution?.display_name || 'Affiliation not available',
          affiliation_verified: Boolean(institution?.display_name),
          institution_ror: institution?.ror || '',
          academic_role: null, academic_role_verified: false,
          profile_photo_url: null, photo_status: 'unavailable',
          data_source: 'OpenAlex publication authorship',
          country, research_areas: topic, papers: (topicPapers.get(id) || []).filter(paper => paper.title),
          orcid: normalizeOrcid(author.orcid || author.ids?.orcid || author.observed_orcids?.[0]),
          biography: 'This person is listed as an author on scholarly records matching the search. The matched query is not a verified specialty or biography.',
          research_topics_source: 'Matched publication search query (not a verified author specialty)',
          works_count: null, citation_count: null,
          profile_url: `https://openalex.org/authors/${id.split('/').pop()}`,
        });
      }
    }
    // Most matching papers first. The sort is stable, so lead authors stay ahead of the rest.
    const results = includeAllAuthors ? [...people.values()]
      : [...people.values()].sort((left, right) => right.papers.length - left.papers.length).slice(0, limit);
    // OpenAlex author searches are frequently empty for topical queries, while
    // the works response exposes the matching publication count. Keep that
    // source pagination signal alongside the array without changing the array
    // contract used by existing consumers.
    Object.defineProperty(results, 'institutions', {
      value: [...paperInstitutions.values()].sort((left, right) => right.matching_works - left.matching_works).slice(0, 12),
      enumerable: false,
    });
    const totalWorks = Number(payload.meta?.count);
    Object.defineProperty(results, 'hasMore', {
      value: Number.isFinite(totalWorks) && page * 25 < totalWorks,
      enumerable: false,
    });
    return results;
  } catch (error) {
    return emptyOrThrow(error, strictOptions);
  }
}

export async function searchOpenAlexInstitutions(query, limit = 6, strictOptions = {}) {
  try {
    const directUrl = `${OPENALEX_BASE}/institutions?search=${encodeURIComponent(query)}&per_page=${limit}&sort=relevance_score:desc${OPENALEX_CONTACT}`;
    const res = await fetchResearchSource('openalex_institutions', query, limit, 'relevance', directUrl, strictOptions);
    if (!res.ok) throw new Error(`OpenAlex institution request failed: ${res.status}`);
    const data = await res.json();
    const byName = (data.results || []).map(i => ({
      id: i.id,
      name: i.display_name,
      type: i.type || 'institution',
      country: i.country_code || '',
      works_count: i.works_count || 0,
      cited_by_count: i.cited_by_count || 0,
      ror: i.ror || '',
      image_url: i.image_url || '',
      url: i.homepage_url || `https://openalex.org/institutions/${i.id?.split('/').pop()}`,
    }));
    // The index matches institution names only. For a topic, show where the
    // authors of the matching papers work instead of an empty list.
    if (!byName.length && strictOptions.publicationFallback === true) {
      const people = await searchResearchPeopleByPublications(query, 25, strictOptions);
      return combineInstitutions([], people, limit);
    }
    return byName;
  } catch (error) {
    return emptyOrThrow(error, strictOptions);
  }
}

export async function searchArxiv(query, limit = 5, sort = 'relevance', strictOptions = {}) {
  try {
    const sortBy = sort === 'recent' ? 'submittedDate' : 'relevance';
    const directUrl = `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(buildScholarlyQuery('arxiv', query))}&start=${((strictOptions.page || 1) - 1) * limit}&max_results=${limit}&sortBy=${sortBy}&sortOrder=descending`;
    const res = await fetchResearchSource('arxiv', query, limit, sort, directUrl, strictOptions);
    if (!res.ok) throw new Error(`arXiv request failed: ${res.status}`);
    const text = await res.text();
    const entries = parseArxivFeed(text);
    return entries.map(entry => {
      const published = entry.published;
      const submissionDate = completePublicationDate(typeof published === 'string' ? published.slice(0, 10) : '');
      const year = submissionDate ? Number(submissionDate.slice(0, 4)) : null;
      return {
        id: entry.id,
        title: entry.title,
        authors: entry.authors.slice(0, 4).join(', '),
        summary: entry.summary.slice(0, 4000),
        year,
        url: entry.id,
        type: 'preprint',
        publication_status: 'preprint',
        ...(submissionDate ? { preprint_submission_date: submissionDate } : {}),
        source: 'arXiv',
        cited_by_count: 0,
        open_access: true,
        _score: year ? Math.max(0, 10 - (new Date().getFullYear() - year) * 0.5) : 0, // recency only for arXiv
      };
    });
  } catch (error) {
    return emptyOrThrow(error, strictOptions);
  }
}

// Preserve only complete, valid provider dates; never invent missing components.
export function completePublicationDate(value) {
  const text = Array.isArray(value) && value.length === 3 && value.every(Number.isInteger)
    ? value.map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0')).join('-')
    : typeof value === 'string' ? value : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return '';
  const date = new Date(text + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text ? text : '';
}

export async function searchEuropePMC(query, limit = 5, strictOptions = {}) {
  try {
    const directUrl = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(buildScholarlyQuery('europe_pmc', query))}&format=json&resultType=core&pageSize=${limit}&cursorMark=${encodeURIComponent(strictOptions.cursor || '*')}`;
    const res = await fetchResearchSource('europe_pmc', query, limit, 'relevance', directUrl, strictOptions);
    if (!res.ok) throw new Error(`Europe PMC request failed: ${res.status}`);
    const data = await res.json();
    if (typeof strictOptions.onCursor === 'function') strictOptions.onCursor(typeof data.nextCursorMark === 'string' && data.nextCursorMark !== (strictOptions.cursor || '*') && data.nextCursorMark.length <= 2048 ? data.nextCursorMark : null);
    return (data.resultList?.result || []).map(r => {
      const year = parseInt(r.pubYear) || null;
      const publicationTypes = [...new Set([...(Array.isArray(r.pubTypeList?.pubType) ? r.pubTypeList.pubType : []), ...(typeof r.pubType === 'string' ? r.pubType.split(';') : [])].filter(value => typeof value === 'string' && value.trim()).map(value => value.trim()))];
      const isRetracted = publicationTypes.some(value => value.toLowerCase() === 'retracted publication');
      const citedBy = parseInt(r.citedByCount) || 0;
      return {
        id: r.id || r.pmid || '',
        doi: r.doi || '',
        title: r.title || 'Untitled',
        authors: r.authorString || '',
        summary: (r.abstractText || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 4000),
        year,
        publication_date: completePublicationDate(r.firstPublicationDate),
        url: r.doi ? `https://doi.org/${r.doi}` : `https://europepmc.org/article/${r.source}/${r.id}`,
        type: r.pubType || publicationTypes[0] || '',
        publication_types: publicationTypes,
        ...(isRetracted ? { is_retracted: true, publication_status: 'retracted' } : {}),
        source: 'Europe PMC',
        cited_by_count: citedBy,
        open_access: r.isOpenAccess === 'Y',
        _score: Math.min(Math.log10(citedBy + 1) * 10, 40) + Math.max(0, 10 - (new Date().getFullYear() - (year || 2000)) * 0.5),
      };
    });
  } catch (error) {
    return emptyOrThrow(error, strictOptions);
  }
}

/**
 * Abstracts for papers that arrived without one, from Europe PMC, keyed by DOI.
 * Missing or unavailable abstracts are simply absent: this never blocks results.
 */
export async function fetchMissingAbstracts(papers, { signal = undefined } = {}) {
  const dois = [...new Set((papers || []).filter(paper => !String(paper?.summary || '').trim())
    .map(paper => normalizeDoi(paper?.doi)).filter(doi => doi && !/["\\\s,]/.test(doi)))].slice(0, 25);
  if (!dois.length) return new Map();
  const params = new URLSearchParams({ provider: 'europe_pmc', limit: String(dois.length), dois: dois.join(',') });
  const response = await fetchWithTimeout(apiUrl(`/api/discovery?${params}`), { signal });
  if (!response.ok) return new Map();
  const wanted = new Set(dois);
  const found = new Map();
  for (const item of (await response.json())?.resultList?.result || []) {
    const doi = normalizeDoi(item?.doi);
    const summary = String(item?.abstractText || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 4000);
    if (wanted.has(doi) && summary) found.set(doi, summary);
  }
  return found;
}

export async function searchCrossref(query, limit = 5, sort = 'relevance', strictOptions = {}) {
  try {
    const params = new URLSearchParams({
      'query.bibliographic': buildScholarlyQuery('crossref', query),
      rows: String(limit),
      offset: String(((strictOptions.page || 1) - 1) * limit),
      select: 'DOI,title,author,abstract,published,container-title,type,is-referenced-by-count,URL',
    });
    if (RESEARCH_CONTACT_EMAIL) params.set('mailto', RESEARCH_CONTACT_EMAIL);
    if (sort === 'recent') {
      params.set('sort', 'published');
      params.set('order', 'desc');
    }
    const directUrl = `https://api.crossref.org/works?${params}`;
    const res = await fetchResearchSource('crossref', query, limit, sort, directUrl, strictOptions);
    if (!res.ok) throw new Error(`Crossref request failed: ${res.status}`);
    const data = await res.json();

    return (data.message?.items || []).map((work) => {
      const dateParts = work.published?.['date-parts']?.[0] || [];
      const year = Number(dateParts[0]) || null;
      const authors = (work.author || []).slice(0, 4).map((author) =>
        [author.given, author.family].filter(Boolean).join(' ')
      ).filter(Boolean).join(', ');
      const citedBy = Number(work['is-referenced-by-count']) || 0;
      const abstract = (work.abstract || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

      return {
        id: work.DOI || work.URL,
        doi: work.DOI || '',
        title: work.title?.[0] || 'Untitled',
        authors,
        summary: abstract.slice(0, 4000),
        year,
        publication_date: completePublicationDate(dateParts),
        url: work.DOI ? `https://doi.org/${work.DOI}` : work.URL,
        type: work.type || '',
        publication_types: typeof work.type === 'string' && work.type.trim() ? [work.type.trim()] : [],
        ...(work.type === 'posted-content' ? { publication_status: 'posted-content' } : {}),
        source: work['container-title']?.[0] || 'Crossref',
        cited_by_count: citedBy,
        open_access: false,
        _score: Math.min(Math.log10(citedBy + 1) * 10, 40)
          + Math.max(0, 10 - (new Date().getFullYear() - (year || 2000)) * 0.5),
      };
    });
  } catch (error) {
    return emptyOrThrow(error, strictOptions);
  }
}

export async function searchSemanticScholar(query, limit = 8, strictOptions = {}) {
  try {
    const fields = [
      'paperId', 'title', 'authors', 'year', 'abstract', 'url', 'venue',
      'citationCount', 'openAccessPdf', 'externalIds', 'publicationDate',
      'publicationTypes',
    ].join(',');
    const params = new URLSearchParams({ query, limit: String(limit), offset: String(((strictOptions.page || 1) - 1) * limit), fields });
    const directUrl = `https://api.semanticscholar.org/graph/v1/paper/search?${params}`;
    const response = await fetchResearchSource('semantic_scholar', query, limit, 'relevance', directUrl, strictOptions);
    if (!response.ok) throw new Error(`Semantic Scholar request failed: ${response.status}`);
    const data = await response.json();
    return (data.data || []).map(paper => {
      const doi = paper.externalIds?.DOI || '';
      const publicationDate = completePublicationDate(paper.publicationDate);
      const publicationTypes = Array.isArray(paper.publicationTypes) ? paper.publicationTypes.filter(value => typeof value === 'string' && value.trim()) : [];
      return {
        id: paper.paperId,
        doi,
        title: paper.title || 'Untitled',
        authors: (paper.authors || []).slice(0, 4).map(author => author.name).filter(Boolean).join(', '),
        summary: (paper.abstract || '').slice(0, 4000),
        year: paper.year || (publicationDate ? Number(publicationDate.slice(0, 4)) : null),
        publication_date: publicationDate,
        publication_types: publicationTypes,
        url: doi ? `https://doi.org/${doi}` : paper.openAccessPdf?.url || paper.url,
        type: publicationTypes[0] || '',
        source: paper.venue || 'Semantic Scholar',
        source_index: 'Semantic Scholar',
        cited_by_count: paper.citationCount || 0,
        open_access: Boolean(paper.openAccessPdf?.url),
      };
    });
  } catch (error) {
    return emptyOrThrow(error, strictOptions);
  }
}

function normalizeSearchText(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function normalizedTitle(title) {
  return normalizeSearchText(title).slice(0, 100);
}

const NON_PAPER_TYPES = new Set([
  'book', 'book-series', 'book-set', 'edited-book', 'reference-book', 'monograph',
  'book-chapter', 'book-part', 'reference-entry', 'dataset', 'data-set', 'database', 'component',
  'journal', 'journal-issue', 'journal-volume', 'journal-supplement', 'proceedings',
  'proceedings-series', 'report', 'report-series', 'dissertation', 'thesis', 'grant',
  'peer-review', 'standard',
]);

function isScholarlyWorkRecord(paper) {
  const title = String(paper?.title || '').replace(/\s+/g, ' ').trim();
  if (!title || title.toLowerCase() === 'untitled') return false;
  const type = String(paper?.type || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (NON_PAPER_TYPES.has(type)) return false;
  return !/^(?:table|figure|fig\.?|supplementary(?: material)?|supplemental(?: material)?|appendix)\s*(?:[a-z]?\d+|[ivxlcdm]+)?\s*[:.\-]/i.test(title);
}

const QUERY_STOP_WORDS = new Set([
  'and', 'for', 'from', 'into', 'the', 'this', 'that', 'using', 'with', 'aware',
]);

function queryRoot(term) {
  if (term.endsWith('ies') && term.length > 5) return `${term.slice(0, -3)}y`;
  if (term.endsWith('ics') && term.length > 6) return term.slice(0, -3);
  if (term.endsWith('ing') && term.length > 6) return term.slice(0, -3);
  if (term.endsWith('ed') && term.length > 5) return term.slice(0, -2);
  if (term.endsWith('es') && term.length > 5) return term.slice(0, -2);
  if (term.endsWith('s') && term.length > 4) return term.slice(0, -1);
  return term;
}

function queryTerms(query) {
  return topicWords([...new Set(
    normalizedTitle(query).split(' ')
      .filter(term => (term.length > 2 || term === 'ai') && !QUERY_STOP_WORDS.has(term))
  )]);
}

const TERM_SYNONYMS = {
  ageing: ['aging', 'older adult', 'elderly'],
  trustworthy: ['trust', 'responsib', 'ethic', 'fair', 'explain'],
  uncertainty: ['probabili', 'stochastic', 'confidence'],
  vulnerable: ['pedestrian', 'cyclist'],
};

function termMatches(searchable, term) {
  if (term === 'ai') {
    return /\bai\b/i.test(searchable) || searchable.includes('artificial intelligence');
  }
  const alternatives = TERM_SYNONYMS[term] || [];
  return searchable.includes(term)
    || searchable.includes(queryRoot(term))
    || alternatives.some(alternative => searchable.includes(alternative));
}

function queryCoverage(paper, query) {
  const terms = queryTerms(query);
  if (!terms.length) return 0.5;
  const searchable = normalizeSearchText(`${paper.title || ''} ${paper.summary || ''}`);
  const matches = terms.filter(term => termMatches(searchable, term)).length;
  return matches / terms.length;
}

function matchesLeadConcept(paper, query) {
  const [leadTerm] = queryTerms(query);
  if (!leadTerm) return true;
  const searchable = normalizeSearchText(`${paper.title || ''} ${paper.summary || ''}`);
  return termMatches(searchable, leadTerm);
}

function negatesLeadConcept(paper, query) {
  const [leadTerm] = queryTerms(query);
  if (!leadTerm) return false;
  const searchable = normalizeSearchText(`${paper.title || ''} ${paper.summary || ''}`);
  const root = queryRoot(leadTerm);
  return [`without ${leadTerm}`, `without ${root}`, `non-${leadTerm}`, `non ${leadTerm}`]
    .some(pattern => searchable.includes(pattern));
}

function discoveryScore(paper, index, profile) {
  const year = Number(paper.year) || 0;
  const age = year ? Math.max(0, new Date().getFullYear() - year) : 30;
  const citations = Math.log10((Number(paper.cited_by_count) || 0) + 1);
  const title = String(paper.title || '').toLowerCase();
  const isSurvey = /(survey|review|overview|systematic|tutorial|state of the art|primer)/i.test(title);
  const recencyWeight = profile.recency === 'latest' ? 38 : profile.recency === 'five_years' ? 27 : profile.recency === 'foundational' ? 4 : 18;
  const citationWeight = profile.recency === 'foundational' ? 22 : profile.level === 'beginner' ? 13 : 9;
  const surveyBoost = ['beginner', 'student'].includes(profile.level) || profile.goal === 'understand' ? (isSurvey ? 24 : 0) : (isSurvey ? 6 : 0);
  const ageScore = Math.max(0, 12 - age) / 12;
  const sourceRank = Math.max(0, 1 - (Number(paper._source_rank ?? index) / 12));
  const providerRelevance = Math.min(1, Math.max(0, Number(paper.relevance_score) || 0));
  const coverage = queryCoverage(paper, profile.query);
  const lowCoveragePenalty = coverage < 0.34 ? 55 : 0;
  const adjustedCitationWeight = profile.recency === 'foundational' ? citationWeight : Math.min(citationWeight, 6);
  return coverage * 150
    + providerRelevance * 12
    + sourceRank * 16
    + ageScore * recencyWeight
    + citations * adjustedCitationWeight
    + surveyBoost
    + (paper.open_access ? 4 : 0)
    - lowCoveragePenalty;
}

function categorizePaper(paper, profile) {
  const year = Number(paper.year) || 0;
  const age = year ? new Date().getFullYear() - year : 99;
  const title = String(paper.title || '');
  const survey = /(survey|review|overview|systematic|tutorial|state of the art|primer)/i.test(title);
  if (survey && (['beginner', 'student'].includes(profile.level) || profile.goal === 'understand')) return 'start_here';
  if (age <= 2) return 'latest';
  if ((paper.cited_by_count || 0) >= 100 || survey) return 'foundational';
  return 'relevant';
}

function diversifyPapers(papers, limit) {
  const selected = [];
  const selectedIds = new Set();
  const byIndex = new Map();
  papers.forEach(paper => {
    const index = paper.source_index || paper.source || 'Other';
    if (!byIndex.has(index)) byIndex.set(index, []);
    byIndex.get(index).push(paper);
  });

  // Guarantee breadth before filling by score.
  for (let round = 0; round < 2; round += 1) {
    for (const group of byIndex.values()) {
      const paper = group[round];
      if (paper && selected.length < limit && !selectedIds.has(paper._dedupeKey)) {
        selected.push(paper);
        selectedIds.add(paper._dedupeKey);
      }
    }
  }
  papers.forEach(paper => {
    if (selected.length < limit && !selectedIds.has(paper._dedupeKey)) {
      selected.push(paper);
      selectedIds.add(paper._dedupeKey);
    }
  });
  // Keep the source-balanced prefix in place. Sorting the selected pool again
  // by score would undo the provider round-robin above and can leave the first
  // page dominated by a single index.
  return selected;
}

function normalizeRankingProfile(query, options = {}) {
  const profile = typeof options === 'number' ? { limit: options } : options;
  return {
    query,
    level: profile.level || 'researcher',
    goal: profile.goal || 'review',
    recency: profile.recency || 'balanced',
    limit: Math.min(30, Math.max(1, Number(profile.limit) || 20)),
  };
}

// Some indexes send "&amp;" or "<i>" inside titles and abstracts.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const readable = value => typeof value === 'string' && /&(?:#\d{1,6}|[a-z]{2,4});|<\/?(?:i|b|em|strong|sub|sup|p|jats:[a-z-]+)\b/i.test(value)
  ? value.replace(/<\/?(?:i|b|em|strong|sub|sup|p|jats:[a-z-]+)\b[^>]*>/gi, '').replace(/&(?:#(\d{1,6})|(amp|lt|gt|quot|apos|nbsp));/gi, (whole, code, name) => name ? ENTITIES[name.toLowerCase()] : Number(code) > 31 && Number(code) <= 0x10ffff ? String.fromCodePoint(Number(code)) : ' ') : value;

export function rankPaperRecords(records, query, options = {}) {
  const profile = normalizeRankingProfile(query, options);
  const currentYear = new Date().getFullYear();
  const eligibleRecords = (records || []).flat().filter(Boolean)
    .map(paper => ({ ...paper, title: readable(paper.title), summary: readable(paper.summary) }))
    .filter(isScholarlyWorkRecord)
    // Provider metadata can contain malformed or future publication years.
    // Keep undated records visible, but never present an invalid future year as established research.
    .filter(paper => {
      if (paper.year == null || paper.year === '') return true;
      const year = Number(paper.year);
      return Number.isInteger(year) && year >= 1500 && year <= currentYear;
    })
    .filter(paper => {
      if (!['latest', 'five_years'].includes(profile.recency)) return true;
      if (paper.year == null || paper.year === '') return false;
      const earliestYear = currentYear - (profile.recency === 'latest' ? 2 : 5);
      return Number(paper.year) >= earliestYear;
    });
  const uniqueRecords = mergeScholarlyRecords(eligibleRecords);

  const queryTermCount = queryTerms(profile.query).length;
  const minimumCoverage = queryTermCount > 0 && queryTermCount <= 4 ? 1 : 0.67;
  const ranked = uniqueRecords.map((paper, index) => ({
    ...paper,
    query_coverage: Number(queryCoverage(paper, profile.query).toFixed(2)),
    lead_query_match: matchesLeadConcept(paper, profile.query),
    lead_query_negated: negatesLeadConcept(paper, profile.query),
    discovery_score: Math.round(discoveryScore(paper, index, profile)),
    discovery_category: categorizePaper(paper, profile),
  }))
    .filter(paper => paper.query_coverage >= minimumCoverage && paper.lead_query_match && !paper.lead_query_negated)
    .sort((a, b) => b.discovery_score - a.discovery_score);

  const selected = diversifyPapers(ranked, profile.limit);
  const isRetracted = paper => paper.is_retracted === true || paper.publication_status === 'retracted';
  const recommendable = selected.filter(paper => !isRetracted(paper));
  const startCandidates = recommendable
    .filter(paper => paper.discovery_category === 'start_here')
    .concat(recommendable.filter(paper => paper.discovery_category !== 'start_here'))
    .slice(0, 3);
  const startIds = new Set(startCandidates.map(paper => paper._dedupeKey));

  return markPossiblePublicationVersions(selected).map(paper => ({
    ...paper,
    discovery_category: isRetracted(paper) ? 'retracted' : startIds.has(paper._dedupeKey) ? 'start_here' : paper.discovery_category,
  }));
}

// Retrieve broadly, preserve source health, deduplicate, then rank for the user's level and goal.
export async function searchAllPapersWithStatus(question, options = {}) {
  options.signal?.throwIfAborted();
  // The indexes are mostly English, so a Greek question is searched by its English topic.
  const translated = englishTopic(question);
  const query = translated || question;
  const normalizedProfile = normalizeRankingProfile(query, options);
  const proxyBaseUrl = options && typeof options === 'object' && 'proxyBaseUrl' in options
    ? options.proxyBaseUrl
    : '';
  const page = Number(options.page ?? 1);
  if (!Number.isInteger(page) || page < 1 || page > 200) throw new Error('Invalid scholarly page.');
  const sourceRequestOptions = {
    page,
    throwOnError: true,
    ...(options.signal ? { signal: options.signal } : {}),
    ...(typeof proxyBaseUrl === 'string' && proxyBaseUrl
      ? { proxyBaseUrl }
      : {}),
  };
  const sort = ['latest', 'five_years'].includes(normalizedProfile.recency) ? 'recent' : 'relevance';
  // Fetch a bounded candidate pool before DOI deduplication and strict relevance
  // filtering; the final display limit and provider request count stay unchanged.
  const candidateLimit = Math.min(30, Math.max(12, normalizedProfile.limit * 2));
  let nextEuropePmcCursor = options.europePmcCursor || null;
  const definitions = [
    { id: 'openalex', label: 'OpenAlex', load: () => searchOpenAlexWorks(query, candidateLimit, sort, sourceRequestOptions) },
    { id: 'arxiv', label: 'arXiv', load: () => searchArxiv(query, Math.min(12, candidateLimit), sort, sourceRequestOptions) },
    { id: 'europe_pmc', label: 'Europe PMC', load: () => searchEuropePMC(query, candidateLimit, { ...sourceRequestOptions, cursor: options.europePmcCursor || '', onCursor: value => { nextEuropePmcCursor = value; } }) },
    { id: 'crossref', label: 'Crossref', load: () => searchCrossref(query, candidateLimit, sort, sourceRequestOptions) },
    { id: 'semantic_scholar', label: 'Semantic Scholar', load: () => searchSemanticScholar(query, candidateLimit, sourceRequestOptions) },
  ];

  // Europe PMC requires a cursor; do not pretend its first page is a new page.
  // Semantic Scholar relevance search has a 1,000-record provider ceiling.
  const enabled = definitions.filter(source => (page === 1 || source.id !== 'europe_pmc' || Boolean(options.europePmcCursor))
    && (source.id !== 'semantic_scholar' || page * candidateLimit <= 1000));
  const sourceLatencyMs = new Map();
  const settled = await Promise.allSettled(enabled.map(async source => {
    const start = options.includeSourceLatency ? performance.now() : null;
    try {
      if (!options.sourceSession || page !== 1) return await source.load();
      const result = await options.sourceSession.run(source.id, async () => {
        const records = await source.load();
        return { records, cursor: source.id === 'europe_pmc' ? nextEuropePmcCursor : null };
      }, options.signal);
      if (source.id === 'europe_pmc') nextEuropePmcCursor = result.cursor;
      return result.records;
    } finally {
      if (start !== null) sourceLatencyMs.set(source.id, Math.round(performance.now() - start));
    }
  }));
  options.signal?.throwIfAborted();
  const sourceStatus = settled.map((result, sourceIndex) => ({
    id: enabled[sourceIndex].id,
    label: enabled[sourceIndex].label,
    status: result.status === 'fulfilled' ? 'available' : 'unavailable',
    count: result.status === 'fulfilled' ? result.value.length : 0,
    ...(options.includeSourceLatency ? { latency_ms: sourceLatencyMs.get(enabled[sourceIndex].id) } : {}),
    error_status: result.status === 'rejected' ? httpStatusFromError(result.reason) : null,
    error_code: result.status === 'rejected' && ['DISCOVERY_RATE_LIMIT_UNAVAILABLE', 'PROVIDER_COORDINATION_UNAVAILABLE', 'DISCOVERY_RATE_LIMITED', 'SOURCE_COORDINATION_DEFERRED', 'SOURCE_RATE_LIMITED', 'SOURCE_TIMEOUT', 'INVALID_SOURCE_RESPONSE'].includes(result.reason?.code) ? result.reason.code : null,
  }));
  const sources = settled.map((result, sourceIndex) => result.status === 'fulfilled'
    ? result.value.map((item, itemIndex) => ({
        ...item,
        source_index: enabled[sourceIndex].label,
        _source_rank: itemIndex,
      }))
    : []);

  return {
    papers: rankPaperRecords(sources.flat(), query, normalizedProfile),
    europe_pmc_cursor: nextEuropePmcCursor,
    source_status: sourceStatus,
    searched_as: translated || '',
    available_source_count: sourceStatus.filter(source => source.status === 'available').length,
    unavailable_source_count: sourceStatus.filter(source => source.status === 'unavailable').length,
  };
}

export async function searchAllPapers(query, options = {}) {
  const result = await searchAllPapersWithStatus(query, options);
  return result.papers;
}

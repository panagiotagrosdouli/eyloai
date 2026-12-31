// @ts-nocheck
import { normalizeDoi, normalizeScholarlyTitle } from '../../src/lib/scholarly-metadata.js';
const MAX_ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 10_000;
const PER_HOST_CONCURRENCY = 3;

export class ProviderError extends Error {
  constructor(provider, message, status = 0) {
    super(message);
    this.name = 'ProviderError';
    this.provider = provider;
    this.status = status;
  }
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function decodeXml(value = '') {
  return String(value)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ').trim();
}

function xmlValue(block, tag) {
  const match = String(block || '').match(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'i'));
  return match ? decodeXml(match[1]) : '';
}

function openAlexEmail() {
  const email = String(process.env.RESEARCH_CONTACT_EMAIL || '').trim();
  return email ? '&mailto=' + encodeURIComponent(email) : '';
}

export async function fetchWithRetry(url, { provider, fetcher = globalThis.fetch, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetcher(url, { signal: controller.signal, headers: { accept: 'application/json, application/atom+xml' } });
      if (response.ok) return response;
      const status = Number(response.status || 0);
      if (status !== 429 && status < 500) {
        throw new ProviderError(provider, provider + ' returned HTTP ' + status, status);
      }
      lastError = new ProviderError(provider, provider + ' returned HTTP ' + status + ' after attempt ' + attempt, status);
      if (attempt < MAX_ATTEMPTS) await delay(500 * attempt);
    } catch (error) {
      lastError = error instanceof ProviderError
        ? error
        : new ProviderError(provider, provider + ' request failed: ' + (error?.message || 'network error'));
      // Other 4xx responses will not succeed on a retry.
      if (lastError.status && lastError.status !== 429 && lastError.status < 500) break;
      // HTTP 429/5xx already waited above.
      if (!(error instanceof ProviderError) && attempt < MAX_ATTEMPTS) await delay(500 * attempt);
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastError || new ProviderError(provider, provider + ' request failed');
}

// Records merge on a shared DOI, or on a shared title when their DOIs do not
// conflict. The merged record lists every provider that returned it.
export function dedupeCandidates(candidates) {
  const kept = [];
  const byDoi = new Map();
  const byTitle = new Map();
  for (const candidate of candidates) {
    const title = normalizeScholarlyTitle(candidate.title);
    if (!title) continue;
    const doi = normalizeDoi(candidate.doi);
    const match = (doi && byDoi.get(doi))
      || (byTitle.get(title) || []).find(item => !doi || !item.doi || normalizeDoi(item.doi) === doi);
    const record = match || { ...candidate, providers: [] };
    if (!match) {
      kept.push(record);
      byTitle.set(title, [...(byTitle.get(title) || []), record]);
    } else if (doi && !record.doi) {
      record.doi = candidate.doi;
    }
    if (doi) byDoi.set(doi, record);
    if (candidate.provider && !record.providers.includes(candidate.provider)) record.providers.push(candidate.provider);
  }
  return kept;
}

export function compositeScore(candidate, now = new Date().getFullYear()) {
  const age = Math.max(0, now - Number(candidate.year || now));
  const recency = Math.max(0, 10 - 0.5 * age);
  const citations = Math.min(Math.log10(Number(candidate.citationCount || 0) + 1) * 10, 40);
  const relevance = Math.min(1, Math.max(0, Number(candidate.relevanceScore || 0))) * 50;
  return Number((recency + citations + relevance).toFixed(3));
}

function openAlexUrl(query, limit = 8, kind = 'works', ids = []) {
  const params = new URLSearchParams({ per_page: String(limit) });
  if (kind === 'works') {
    params.set('search', query);
    params.set('sort', 'relevance_score:desc');
  } else {
    // OpenAlex rejects a relevance sort on requests that have no search term.
    params.set('filter', 'id:' + ids.join('|'));
  }
  const apiKey = String(process.env.OPENALEX_API_KEY || '').trim();
  if (apiKey) params.set('api_key', apiKey);
  return 'https://api.openalex.org/' + kind + '?' + params.toString() + openAlexEmail();
}

function arxivUrl(query, limit = 4) {
  const params = new URLSearchParams({
    search_query: 'all:' + query,
    start: '0',
    max_results: String(limit),
    sortBy: 'relevance',
    sortOrder: 'descending',
  });
  return 'https://export.arxiv.org/api/query?' + params.toString();
}

function europePmcUrl(query, limit = 4) {
  const params = new URLSearchParams({
    query,
    format: 'json',
    resultType: 'core',
    pageSize: String(limit),
  });
  return 'https://www.ebi.ac.uk/europepmc/webservices/rest/search?' + params.toString();
}

function parseOpenAlexWorks(payload) {
  return (payload.results || []).filter(item => item?.title).map(item => ({
    provider: 'openalex',
    title: item.title,
    abstract: '',
    year: Number(item.publication_year) || null,
    citationCount: Number(item.cited_by_count) || 0,
    relevanceScore: Number(item.relevance_score) || 0.5,
    url: item.doi || item.id || '',
    doi: item.doi || '',
    authors: (item.authorships || []).slice(0, 12).map(row => row?.author?.display_name).filter(Boolean),
    authorIds: (item.authorships || []).map(row => row?.author?.id).filter(Boolean),
    institutionIds: (item.authorships || []).flatMap(row => (row?.institutions || []).map(institution => institution?.id)).filter(Boolean),
    source: item.primary_location?.source?.display_name || 'OpenAlex',
  }));
}

function parseArxiv(xml) {
  const entries = [...String(xml || '').matchAll(/<entry>([\s\S]*?)<\/entry>/gi)].map(match => match[1]);
  return entries.map(block => ({
    provider: 'arxiv',
    title: xmlValue(block, 'title'),
    abstract: xmlValue(block, 'summary'),
    year: Number((xmlValue(block, 'published') || '').slice(0, 4)) || null,
    citationCount: 0,
    relevanceScore: 0.5,
    url: xmlValue(block, 'id'),
    doi: '',
    authors: [...block.matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/gi)].map(match => decodeXml(match[1])),
    authorIds: [],
    institutionIds: [],
    source: 'arXiv',
  }));
}

function parseEuropePmc(payload) {
  return (payload?.resultList?.result || []).filter(item => item?.title).map(item => ({
    provider: 'europe_pmc',
    title: item.title,
    abstract: item.abstractText || '',
    year: Number(item.pubYear) || null,
    citationCount: Number(item.citedByCount || item.citedBy || 0) || 0,
    relevanceScore: Number(item.score) ? Math.min(1, Number(item.score) / 10) : 0.5,
    url: item.doi ? 'https://doi.org/' + item.doi : (item.fullTextUrlList?.fullTextUrl?.[0]?.url || ''),
    doi: item.doi || '',
    authors: (item.authorList?.author || []).slice(0, 12).map(author => author?.fullName).filter(Boolean),
    authorIds: [],
    institutionIds: [],
    source: 'Europe PMC',
  }));
}

async function parseResponse(provider, response) {
  if (provider === 'arxiv') return parseArxiv(await response.text());
  return provider === 'europe_pmc' ? parseEuropePmc(await response.json()) : parseOpenAlexWorks(await response.json());
}

async function runLimited(items, worker, limit = PER_HOST_CONCURRENCY) {
  const output = [];
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      output[index] = await worker(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, next));
  return output;
}

async function retrieveOnce(queries, options = {}) {
  const jobs = queries.flatMap(query => [
    { provider: 'openalex', url: openAlexUrl(query, 8), query },
    { provider: 'arxiv', url: arxivUrl(query, 4), query },
    { provider: 'europe_pmc', url: europePmcUrl(query, 4), query },
  ]);
  const grouped = new Map();
  for (const job of jobs) {
    const host = new URL(job.url).host;
    if (!grouped.has(host)) grouped.set(host, []);
    grouped.get(host).push(job);
  }
  const warnings = [];
  const batches = await Promise.all([...grouped.values()].map(group => runLimited(group, async job => {
    try {
      const response = await fetchWithRetry(job.url, { provider: job.provider, fetcher: options.fetcher });
      return { records: await parseResponse(job.provider, response), warning: null };
    } catch (error) {
      const warning = {
        provider: job.provider,
        code: error?.status === 429 ? 'RATE_LIMITED' : 'PROVIDER_UNAVAILABLE',
        message: error?.message || 'Provider request failed',
      };
      warnings.push(warning);
      return { records: [], warning };
    }
  })));
  const records = batches.flat().flatMap(batch => batch.records || []).map(record => ({
    ...record,
    score: compositeScore(record),
  }));
  return { records: dedupeCandidates(records).sort((a, b) => b.score - a.score), warnings };
}

async function fetchOpenAlexEntities(kind, ids, options = {}) {
  const uniqueIds = [...new Set(ids.filter(id => /^https?:\/\/openalex\.org\/[AI]\d+$/i.test(String(id))).map(id => String(id).split('/').pop()))].slice(0, 50);
  if (!uniqueIds.length) return [];
  try {
    const response = await fetchWithRetry(openAlexUrl('', 50, kind, uniqueIds), { provider: 'openalex_' + kind, fetcher: options.fetcher });
    const data = await response.json();
    return (data.results || []).map(item => kind === 'authors'
      ? { id: item.id, name: item.display_name, institution: item.last_known_institutions?.[0]?.display_name || '', worksCount: item.works_count || 0, citationCount: item.cited_by_count || 0, profileUrl: item.id }
      : { id: item.id, name: item.display_name, country: item.country_code || '', worksCount: item.works_count || 0, citationCount: item.cited_by_count || 0, profileUrl: item.homepage_url || item.id });
  } catch {
    return [];
  }
}

export async function retrieveResearch({ query, interpretations = [], keyTerms = [], fetcher } = {}) {
  const primaryQueries = [...new Set(interpretations.filter(Boolean).map(String))].slice(0, 4);
  const first = await retrieveOnce(primaryQueries.length ? primaryQueries : [query], { fetcher });
  let warnings = [...first.warnings];
  let records = first.records;
  const queriesUsed = primaryQueries.length ? primaryQueries : [query];
  if (!records.length && query && !queriesUsed.includes(query)) {
    const fallback = await retrieveOnce([query], { fetcher });
    records = fallback.records;
    warnings = warnings.concat(fallback.warnings);
    queriesUsed.push(query);
  }
  const keyQuery = keyTerms.filter(Boolean).join(' ');
  if (!records.length && keyQuery && !queriesUsed.includes(keyQuery)) {
    const fallback = await retrieveOnce([keyQuery], { fetcher });
    records = fallback.records;
    warnings = warnings.concat(fallback.warnings);
    queriesUsed.push(keyQuery);
  }
  const top = records.slice(0, 20);
  const authorIds = top.flatMap(record => record.authorIds || []);
  const institutionIds = top.flatMap(record => record.institutionIds || []);
  const [researchers, institutions] = await Promise.all([
    fetchOpenAlexEntities('authors', authorIds, { fetcher }),
    fetchOpenAlexEntities('institutions', institutionIds, { fetcher }),
  ]);
  if (!researchers.length && authorIds.length) warnings.push({ provider: 'openalex_authors', code: 'PROVIDER_UNAVAILABLE', message: 'Author metadata was unavailable.' });
  if (!institutions.length && institutionIds.length) warnings.push({ provider: 'openalex_institutions', code: 'PROVIDER_UNAVAILABLE', message: 'Institution metadata was unavailable.' });
  return { records: top, researchers: researchers.sort((a, b) => b.citationCount - a.citationCount), institutions: institutions.sort((a, b) => b.citationCount - a.citationCount), warnings, queriesUsed };
}

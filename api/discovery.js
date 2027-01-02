import { authorSearchParams } from '../src/lib/author-name-search.mjs';
import { buildScholarlyQuery } from '../src/lib/scholarly-query.mjs';
import { applyCors } from '../src/lib/api-cors.mjs';
import { fetchWithScholarlyBackoff } from '../src/lib/scholarly-provider-backoff.mjs';
import { readBoundedScholarlyResponse, ScholarlyResponseTooLargeError } from '../src/lib/discovery-response-limit.mjs';
import { normalizeDoi } from '../src/lib/citation-verification.mjs';
import { validScholarlyProviderPayload } from '../src/lib/scholarly-provider-envelope.mjs';
import { scholarlyResilience, providerMinimumGap, waitForSharedResult } from '../server/scholarly-resilience.mjs';
import { consumeDiscoveryQuota } from '../server/discovery-rate-limit.mjs';
import { MAX_SHARED_SCHOLARLY_CACHE_BYTES, ProviderCoordinationError, scholarlyCacheKey, scholarlyProviderCoordinator, scholarlyProviderGroup } from '../server/scholarly-provider-coordination.mjs';

const PROVIDERS = new Set([
  'openalex_works',
  'openalex_authors',
  'openalex_institutions',
  'arxiv',
  'europe_pmc',
  'crossref',
  'semantic_scholar',
]);

const MAX_QUERY_LENGTH = 500;
const MAX_LIMIT = 30;
const MAX_ABSTRACT_DOIS = 25;

// Only well-formed DOIs reach the provider's query language; anything else rejects the request.
function abstractDois(value) {
  if (value === undefined) return [];
  if (typeof value !== 'string' || value.length > 4000) return null;
  const dois = [...new Set(value.split(',').map(item => normalizeDoi(item.trim())))];
  return dois.length <= MAX_ABSTRACT_DOIS && dois.every(doi => doi && !/["\\\s]/.test(doi)) ? dois : null;
}
// Citation links of one work: the papers it cites, the papers citing it, or related ones.
const WORK_LINKS = { self: '', references: 'cited_by', cited_by: 'cites', related: 'related_to' };
function connectedWorksRequest(work, link) {
  if (typeof work !== 'string' || typeof link !== 'string' || !Object.hasOwn(WORK_LINKS, link)) return null;
  if (link === 'self') {
    const doi = normalizeDoi(work);
    // A comma or pipe would add another filter clause to the provider request.
    return doi && !/[,|\s"\\]/.test(doi) ? { link, filter: `doi:${doi}` } : null;
  }
  return /^W\d{1,12}$/.test(work) ? { link, filter: `${WORK_LINKS[link]}:${work}` } : null;
}

function connectedWorksUrl({ filter }, limit, page) {
  const params = new URLSearchParams({ filter, per_page: String(limit), page: String(page), sort: 'cited_by_count:desc' });
  authorizeOpenAlex(params);
  return `https://api.openalex.org/works?${params}`;
}

// arXiv may take close to ten seconds to answer from the production region.
// One budget including quota, coordination, upstream body and cache work.
// Leave headroom for the 15s public probe and 20s function limit.
const DISCOVERY_DEADLINE_MS = 12_000;
// How long a request may wait for its turn at one index before it is refused.
const PROVIDER_TURN_WAIT_MS = 6_000;
const PROVIDER_TURN_POLL_MS = 250;

// Institutional and author metadata change less frequently than paper search results.
const providerCacheTtl = provider => ['openalex_authors', 'openalex_institutions'].includes(provider) ? 21_600 : 300;

function abortableDelay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve(undefined);
    }, ms);
    const abort = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      reject(signal.reason);
    };
    signal.addEventListener('abort', abort, { once: true });
  });
}

function boundedLimit(value, fallback = 10) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(parsed)));
}

function contactEmail() {
  return String(
    process.env.RESEARCH_CONTACT_EMAIL
    || process.env.VITE_RESEARCH_CONTACT_EMAIL
    || '',
  ).trim();
}

function authorizeOpenAlex(params) {
  const email = contactEmail();
  const apiKey = String(process.env.OPENALEX_API_KEY || '').trim();
  if (email) params.set('mailto', email);
  if (apiKey) params.set('api_key', apiKey);
}

// The database cache is an internal optimization, not a way around the
// per-request quota or a substitute for validating the provider envelope.
function validatedSharedBody(shared, provider, exactDoi) {
  const expectedType = provider === 'arxiv' ? 'application/atom+xml' : 'application/json';
  if (typeof shared?.body !== 'string' || shared.contentType !== expectedType
    || Buffer.byteLength(shared.body, 'utf8') > MAX_SHARED_SCHOLARLY_CACHE_BYTES) {
    throw new ProviderCoordinationError('cache_response');
  }
  const bytes = Buffer.from(shared.body, 'utf8');
  if (!validScholarlyProviderPayload(provider, bytes, { exactDoi })) {
    throw new ProviderCoordinationError('cache_response');
  }
  return bytes;
}

function providerHeaders(provider) {
  if (provider !== 'semantic_scholar') return {};
  const apiKey = String(process.env.SEMANTIC_SCHOLAR_API_KEY || '').trim();
  return apiKey ? { 'x-api-key': apiKey } : {};
}

function buildProviderUrl(provider, query, limit, sort, page = 1, country = '', exactDoi = '', cursor = '', since = '') {
  const email = contactEmail();

  if (provider === 'openalex_works') {
    const params = new URLSearchParams({
      search: query,
      per_page: String(limit),
      page: String(page),
      sort: sort === 'recent' ? 'publication_date:desc' : 'relevance_score:desc',
    });
    if (since) params.set('filter', `from_publication_date:${since},to_publication_date:${new Date().toISOString().slice(0, 10)}`);
    // OpenAlex holds placeholder dates years ahead, which would come first.
    else if (sort === 'recent') params.set('filter', `to_publication_date:${new Date().toISOString().slice(0, 10)}`);
    authorizeOpenAlex(params);
    return `https://api.openalex.org/works?${params}`;
  }

  if (provider === 'openalex_authors') {
    const params = new URLSearchParams({
      ...authorSearchParams(query, country),
      per_page: String(limit),
      page: String(page),
      sort: 'relevance_score:desc',
    });
    authorizeOpenAlex(params);
    return `https://api.openalex.org/authors?${params}`;
  }

  if (provider === 'openalex_institutions') {
    const params = new URLSearchParams({
      search: query,
      per_page: String(limit),
      sort: 'relevance_score:desc',
    });
    authorizeOpenAlex(params);
    return `https://api.openalex.org/institutions?${params}`;
  }

  if (provider === 'arxiv') {
    const params = new URLSearchParams({
      search_query: buildScholarlyQuery('arxiv', query),
      start: String((page - 1) * limit),
      max_results: String(limit),
      sortBy: sort === 'recent' ? 'submittedDate' : 'relevance',
      sortOrder: 'descending',
    });
    return `https://export.arxiv.org/api/query?${params}`;
  }

  if (provider === 'europe_pmc') {
    const params = new URLSearchParams({
      query: buildScholarlyQuery('europe_pmc', query),
      format: 'json',
      resultType: 'core',
      pageSize: String(limit),
      cursorMark: cursor || '*',
    });
    return `https://www.ebi.ac.uk/europepmc/webservices/rest/search?${params}`;
  }

  if (provider === 'crossref') {
    if (exactDoi) {
      const path = encodeURIComponent(exactDoi);
      return `https://api.crossref.org/works/${path}`;
    }
    const params = new URLSearchParams({
      'query.bibliographic': buildScholarlyQuery('crossref', query),
      rows: String(limit),
      offset: String((page - 1) * limit),
      select: 'DOI,title,author,abstract,published,container-title,type,is-referenced-by-count,URL',
    });
    if (email) params.set('mailto', email);
    if (sort === 'recent') {
      params.set('sort', 'published');
      params.set('order', 'desc');
    }
    return `https://api.crossref.org/works?${params}`;
  }

  if (provider === 'semantic_scholar') {
    const fields = [
      'paperId', 'title', 'authors', 'year', 'abstract', 'url', 'venue',
      'citationCount', 'openAccessPdf', 'externalIds', 'publicationDate',
    ].join(',');
    const params = new URLSearchParams({
      query,
      limit: String(limit),
      offset: String((page - 1) * limit),
      fields,
    });
    return `https://api.semanticscholar.org/graph/v1/paper/search?${params}`;
  }

  return null;
}

// Abstracts that other indexes list without text, asked for in one request.
function abstractsUrl(dois) {
  const params = new URLSearchParams({
    query: dois.map(doi => `DOI:"${doi}"`).join(' OR '),
    format: 'json', resultType: 'core', pageSize: String(dois.length), cursorMark: '*',
  });
  return `https://www.ebi.ac.uk/europepmc/webservices/rest/search?${params}`;
}

function buildProviderUrls(provider, query, limit, sort, page = 1, country = '', exactDoi = '', cursor = '', since = '') {
  const primary = buildProviderUrl(provider, query, limit, sort, page, country, exactDoi, cursor, since);
  if (!primary) return [];
  // arXiv exposes the same Atom API on two first-party hosts. A transient
  // network failure at export.arxiv.org should not make a healthy source look
  // unavailable, but we still preserve the provider identity and never fall
  // back to a third-party mirror.
  if (provider === 'arxiv') {
    const alternate = primary.replace('https://export.arxiv.org', 'https://arxiv.org');
    return [...new Set([primary, alternate])];
  }
  return [primary];
}

function shouldTryProviderUrlFallback(provider, response) {
  return provider === 'arxiv' && response && [502, 503, 504].includes(response.status);
}

export default async function handler(request, response) {
  // CDN and browser caching would otherwise serve hosted hits without
  // executing the shared quota RPC. Retain the server-side result cache.
  if (process.env.VERCEL === '1') {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('CDN-Cache-Control', 'no-store');
    response.setHeader('Vercel-CDN-Cache-Control', 'no-store');
  }
  if (applyCors(request, response, ["GET"])) return;
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'Method not allowed.' });
  }

  const provider = String(request.query?.provider || '');
  const query = String(request.query?.q || '').trim();
  const exactDoi = request.query?.doi === undefined ? '' : normalizeDoi(request.query.doi);
  const sort = String(request.query?.sort || 'relevance');
  const limit = boundedLimit(request.query?.limit, 10);
  const requestedPage = Number(request.query?.page ?? 1);
  if (!Number.isInteger(requestedPage) || requestedPage < 1 || requestedPage > 200) {
    return response.status(400).json({ error: 'Page must be between 1 and 200.' });
  }
  const page = ['openalex_authors', 'openalex_works', 'arxiv', 'crossref', 'semantic_scholar'].includes(provider) ? requestedPage : 1;
  if (provider === 'semantic_scholar' && page > 1 && page * limit > 1000) return response.status(400).json({ error: 'Semantic Scholar search supports at most 1000 records.' });
  const country = String(request.query?.country || '').trim().toUpperCase();
  if (country && !/^[A-Z]{2}$/.test(country)) return response.status(400).json({ error: 'Country must be an ISO two-letter code.' });

  if (!PROVIDERS.has(provider)) {
    return response.status(400).json({ error: 'Unknown discovery provider.' });
  }
  if (request.query?.doi !== undefined && (provider !== 'crossref' || !exactDoi)) {
    return response.status(400).json({ error: 'Provide a valid DOI for Crossref verification.' });
  }
  const dois = abstractDois(request.query?.dois);
  if (!dois || (dois.length && provider !== 'europe_pmc')) return response.status(400).json({ error: `Provide 1 to ${MAX_ABSTRACT_DOIS} valid DOIs.` });
  const wantsLinks = request.query?.work !== undefined || request.query?.link !== undefined;
  const connected = wantsLinks && provider === 'openalex_works' ? connectedWorksRequest(request.query?.work, request.query?.link) : null;
  if (wantsLinks && !connected) return response.status(400).json({ error: 'Provide a valid work and citation link.' });
  if (!exactDoi && !dois.length && !connected && (!query || query.length > MAX_QUERY_LENGTH)) {
    return response.status(400).json({ error: 'Provide a valid research query.' });
  }

  const cursor = request.query?.cursor ?? '';
  if (typeof cursor !== 'string' || cursor.length > 2048 || /[\x00-\x1f\x7f]/.test(cursor) || (cursor && provider !== 'europe_pmc')) return response.status(400).json({ error: 'Invalid provider cursor.' });
  const since = request.query?.since ?? '';
  if (since !== '' && (provider !== 'openalex_works' || typeof since !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(since) || Number.isNaN(Date.parse(since)))) return response.status(400).json({ error: 'Since must be a date such as 2026-01-31.' });
  const providerQuery = dois.length || connected ? '' : query;
  const urls = connected ? [connectedWorksUrl(connected, limit, page)] : dois.length ? [abstractsUrl(dois)] : buildProviderUrls(provider, query, limit, sort, page, provider === 'openalex_authors' ? country : '', exactDoi, cursor, since);
  if (!urls.length) return response.status(400).json({ error: 'Provider configuration is invalid.' });
  const providerGapMs = providerMinimumGap(provider, query);
  const providerGroup = scholarlyProviderGroup(provider);
  const cacheIdentity = [provider, providerQuery, limit, sort, page, country, exactDoi, cursor, ...(dois.length ? [[...dois].sort().join(',')] : []), ...(since ? [`since:${since}`] : []), ...(connected ? [`works:${connected.filter}`] : [])];
  const sharedCacheKey = scholarlyCacheKey('provider-result', cacheIdentity);
  const distributed = process.env.VERCEL === '1';

  const controller = new AbortController();
  const { signal } = controller;
  const timeout = setTimeout(() => controller.abort(new DOMException('Discovery deadline', 'TimeoutError')), DISCOVERY_DEADLINE_MS);
  try {
    // Hosted Vercel traffic requires the one shared atomic quota. Local read-only
    // provider diagnostics do not impersonate a deployed quota service.
    if (process.env.VERCEL === '1') {
      const quota = await waitForSharedResult(consumeDiscoveryQuota(request, {
        signal,
        onUnavailable: diagnostic => console.warn('EYLO_DISCOVERY_QUOTA_UNAVAILABLE', diagnostic),
      }), signal);
      if (quota.status !== 'available') {
        response.setHeader('Cache-Control', 'no-store');
        return response.status(503).json({ error: 'Scholarly discovery quota service is unavailable.', code: 'DISCOVERY_RATE_LIMIT_UNAVAILABLE' });
      }
      if (!quota.allowed) {
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('Retry-After', String(Math.max(1, quota.retryAfterSeconds)));
        response.setHeader('X-RateLimit-Limit', String(quota.limit));
        response.setHeader('X-RateLimit-Remaining', '0');
        return response.status(429).json({ error: 'Research request limit reached. Retry after the indicated delay.', code: 'DISCOVERY_RATE_LIMITED' });
      }
    }

    // A validated shared cache hit requires no upstream slot. Read it before
    // the runtime circuit/busy gate so a provider outage cannot hide it.
    const shared = distributed ? await scholarlyProviderCoordinator.readCache(sharedCacheKey, { signal: controller.signal }) : null;
    const outcome = shared
      ? { status: 200, body: validatedSharedBody(shared, provider, exactDoi), contentType: shared.contentType, cacheable: false, cache: 'SHARED_HIT' }
      : await scholarlyResilience.execute(provider,
      JSON.stringify(cacheIdentity), async () => {
    let reservation = null;
    let completedStatus = 503;
    let retryAfterSeconds = 0;
    if (distributed) {
      const reserveTurn = () => scholarlyProviderCoordinator.reserve({
        provider: providerGroup,
        cacheKey: sharedCacheKey,
        minIntervalMs: providerGapMs,
        maxConcurrent: 1,
        leaseSeconds: 45,
        signal,
      });
      reservation = await reserveTurn();
      // Another request holds the slot or the spacing has not passed yet. Both
      // clear quickly, so wait for a turn. A provider cooldown is never waited out.
      const turnDeadline = Date.now() + PROVIDER_TURN_WAIT_MS;
      while (!reservation.allowed && ['rate_limited', 'concurrency_limited'].includes(reservation.status)
        && Date.now() < turnDeadline) {
        await abortableDelay(PROVIDER_TURN_POLL_MS, signal);
        reservation = await reserveTurn();
      }
      if (!reservation.allowed) {
        if (reservation.status === 'deduplicated') {
          for (let attempt = 0; attempt < 5; attempt++) {
            await abortableDelay(200, controller.signal);
            const shared = await scholarlyProviderCoordinator.readCache(sharedCacheKey, { signal: controller.signal });
            if (shared) return { status: 200, body: validatedSharedBody(shared, provider, exactDoi), contentType: shared.contentType, cacheable: false, cache: 'SHARED_HIT' };
          }
        }
        const retry = Math.max(1, reservation.retry_after_seconds || 1);
        return {
          status: 429,
          body: Buffer.from(JSON.stringify({ error: 'Scholarly source is temporarily rate limited.', code: 'SOURCE_RATE_LIMITED' })),
          retryAfter: String(retry),
          coordinationDenied: true,
          cacheable: false,
        };
      }
    }
    try {
    let upstream;
    for (let urlIndex = 0; urlIndex < urls.length; urlIndex += 1) {
      try {
        signal.throwIfAborted();
        upstream = await waitForSharedResult(fetchWithScholarlyBackoff(urls[urlIndex], {
          signal: controller.signal,
          headers: {
            accept: provider === 'arxiv' ? 'application/atom+xml, application/xml;q=0.9, */*;q=0.8' : 'application/json, */*;q=0.8',
            'user-agent': 'EYLO scholarly discovery proxy',
            ...providerHeaders(provider),
          },
        }, { retryWithoutHeader: !distributed, retryRateLimit: provider === 'semantic_scholar', baseDelayMs: providerGapMs, maxAttempts: distributed && provider !== 'semantic_scholar' ? 1 : 3 }), signal);
      } catch (error) {
        if (signal.aborted || urlIndex + 1 >= urls.length) throw error;
        continue;
      }
      if (!shouldTryProviderUrlFallback(provider, upstream) || urlIndex + 1 >= urls.length) break;
      void upstream.body?.cancel?.().catch(() => {});
    }

    // Never consume an untrusted error body, including a stalled 429 or 5xx.
    if (!upstream.ok) void upstream.body?.cancel().catch(() => {});
    const body = upstream.ok ? await readBoundedScholarlyResponse(upstream, undefined, signal) : Buffer.alloc(0);
    signal.throwIfAborted();
    // A source outage or bot challenge can answer HTTP 200 with an HTML page.
    // This must not become a valid or cached scientific retrieval result.
    const providerContentType = upstream.headers.get('content-type') || '';
    const htmlContent = /text\/html/i.test(providerContentType)
      || /^\s*(?:<!doctype\s+html|<html\b|<head\b|<body\b|<script\b)/i.test(body.toString('utf8', 0, 512));
    // HTTP 200 plus a plausible content type is insufficient: malformed JSON,
    // upstream error objects and invalid Atom feeds cannot become cached
    // scientific results. Do not expose provider body/error details to clients.
    const invalidSource = upstream.ok && (htmlContent
      || !validScholarlyProviderPayload(provider, body, { exactDoi }));
    if (invalidSource) {
      completedStatus = 502;
      return { status: 502, body: Buffer.from(JSON.stringify({ error: 'Scholarly source returned an invalid response.', code: 'INVALID_SOURCE_RESPONSE' })), invalid: true, cacheable: false };
    }
    completedStatus = upstream.status;
    const retryAfter = upstream.headers.get('retry-after');
    const retryValue = String(retryAfter || '').trim();
    const retryDate = Date.parse(retryValue);
    retryAfterSeconds = /^\d+(?:\.\d+)?$/.test(retryValue)
      ? Math.min(86_400, Math.max(1, Math.ceil(Number(retryValue))))
      : Number.isFinite(retryDate) ? Math.min(86_400, Math.max(1, Math.ceil((retryDate - Date.now()) / 1000))) : 0;
    const cacheable = upstream.status === 200 && upstream.ok;
    const contentType = provider === 'arxiv' ? 'application/atom+xml' : 'application/json';
    // Upstream responses may legitimately exceed the database cache limit.
    // Serve those validated results normally without attempting an invalid RPC.
    const sharedBody = distributed && cacheable ? body.toString('utf8') : null;
    if (sharedBody !== null && Buffer.byteLength(sharedBody, 'utf8') <= MAX_SHARED_SCHOLARLY_CACHE_BYTES) {
      try {
        await scholarlyProviderCoordinator.writeCache({
          cacheKey: sharedCacheKey,
          provider: providerGroup,
          body: sharedBody,
          contentType,
          ttlSeconds: providerCacheTtl(provider),
          signal,
        });
      } catch {
        console.warn('EYLO_SCHOLARLY_CACHE_WRITE_FAILED', { provider: providerGroup });
      }
    }
    return { status: upstream.status, body, retryAfter: retryAfterSeconds > 0 ? String(retryAfterSeconds) : null, contentType, cacheable };
    } finally {
      if (distributed && reservation?.allowed) {
        await scholarlyProviderCoordinator.finish({
          provider: providerGroup,
          leaseId: reservation.lease_id,
          status: completedStatus,
          retryAfterSeconds,
        }).catch(() => console.warn('EYLO_SCHOLARLY_PROVIDER_LEASE_RELEASE_FAILED', { provider: providerGroup }));
      }
    }
    }, { signal, minGapMs: providerGapMs, maxWaitMs: distributed ? PROVIDER_TURN_WAIT_MS : 0 });
    if (outcome.invalid) {
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      return response.status(502).json(JSON.parse(outcome.body.toString()));
    }
    // Provider error bodies are untrusted and vary by service. Do not relay
    // them to researchers or store them in browser/provider caches. Preserve
    // the HTTP status and a stable error code so the UI can explain outages.
    if (outcome.status < 200 || outcome.status >= 300) {
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.setHeader('X-EYLO-Source', provider);
      const retryAfterValue = String(outcome.retryAfter || '').trim();
      const retryAfterSeconds = /^\d{1,5}$/.test(retryAfterValue) ? Number(retryAfterValue) : NaN;
      if (Number.isInteger(retryAfterSeconds) && retryAfterSeconds >= 1 && retryAfterSeconds <= 86_400) {
        response.setHeader('Retry-After', String(retryAfterSeconds));
      }
      const code = outcome.status === 429
        ? (outcome.coordinationDenied || outcome.coordinationBusy ? 'SOURCE_COORDINATION_DEFERRED' : 'SOURCE_RATE_LIMITED')
        : outcome.status >= 500 ? 'SOURCE_UNAVAILABLE' : 'SOURCE_REQUEST_FAILED';
      const error = outcome.status === 429
        ? (code === 'SOURCE_COORDINATION_DEFERRED' ? 'EYLO temporarily deferred this scholarly request.' : 'Scholarly source is rate limited.')
        : outcome.status >= 500 ? 'Scholarly source is temporarily unavailable.' : 'Scholarly source rejected the request.';
      return response.status(outcome.status).json({ error, code });
    }
    response.status(outcome.status);
    if (outcome.retryAfter) response.setHeader('Retry-After', outcome.retryAfter);
    // A compromised provider must never turn this same-origin endpoint into
    // an HTML/JavaScript page. Return only the expected scholarly media type.
    response.setHeader('X-Content-Type-Options', 'nosniff');
    const contentType = outcome.contentType || (provider === 'arxiv'
      ? 'application/atom+xml; charset=utf-8'
      : 'application/json; charset=utf-8');
    response.setHeader('Content-Type', contentType.includes(';') ? contentType : `${contentType}; charset=utf-8`);
    // Cache only successful scholarly results. A transient provider outage or
    // rate limit must never poison the shared cache for subsequent researchers.
    response.setHeader('X-EYLO-Cache', outcome.cache || 'MISS');
    response.setHeader(
      'Cache-Control',
      outcome.status === 200 && !distributed ? `public, s-maxage=${providerCacheTtl(provider)}, stale-while-revalidate=600` : 'no-store',
    );
    response.setHeader('X-EYLO-Source', provider);
    return response.send(outcome.body);
  } catch (error) {
    response.setHeader('Cache-Control', 'no-store');
    if (signal.aborted || error?.name === 'AbortError' || error?.name === 'TimeoutError') {
      response.setHeader('Retry-After', '2');
      return response.status(504).json({ code: 'SOURCE_TIMEOUT', error: 'Scholarly source timed out. Please retry.', retryable: true });
    }
    if (error instanceof ProviderCoordinationError) {
      console.warn('EYLO_SCHOLARLY_COORDINATION_UNAVAILABLE', { code: error.code });
      return response.status(503).json({ error: 'Scholarly discovery is temporarily unavailable.', code: 'PROVIDER_COORDINATION_UNAVAILABLE' });
    }
    const oversized = error instanceof ScholarlyResponseTooLargeError;
    return response.status(502).json({
      error: oversized
        ? 'Scholarly source returned an unexpectedly large response.'
        : 'Scholarly source is temporarily unavailable.',
      ...(oversized ? { code: 'SOURCE_RESPONSE_TOO_LARGE' } : {}),
    });
  } finally {
    clearTimeout(timeout);
  }
}

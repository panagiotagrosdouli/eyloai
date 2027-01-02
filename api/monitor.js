import { applyCors } from '../src/lib/api-cors.mjs';
import { readSupabaseApiConfig } from '../server/supabase-config.mjs';
import { monitorWatchlistsQuery } from '../src/lib/monitor-scheduling.mjs';
import {
  readMonitorProviderRecords, boundedOpenAlexAbstract, MonitorProviderResponseError,
} from '../supabase/functions/_shared/monitor-provider-response.mjs';
import { runDailyBriefings } from '../server/daily-briefing.mjs';
import { resumeConfirmedDeletions } from '../server/account-deletion.js';

const OPENALEX_URL = 'https://api.openalex.org/works';
const CROSSREF_URL = 'https://api.crossref.org/works';
const PAPER_WINDOW_DAYS = 30;
const DAY_MS = 86_400_000;
// Journal housekeeping that Crossref registers as articles.
const NOT_A_PAPER = /^(editorial board|front matter|back matter|issue information|table of contents|corrections?|corrigendum|erratum)\b/i;
const GRANTS_URL = 'https://api.grants.gov/v1/api/search2';

function supabaseServerKey() {
  return readSupabaseApiConfig().serverKey;
}

function headers() {
  const key = supabaseServerKey();
  const result = {
    apikey: key,
    'content-type': 'application/json',
  };
  if (!key.startsWith('sb_')) result.authorization = `Bearer ${key}`;
  return result;
}

async function supabase(path, options = {}) {
  const { url } = readSupabaseApiConfig();
  if (!url) throw new Error('Supabase project URL is not configured.');
  const response = await fetch(`${url}/rest/v1/${path}`, { ...options, headers: { ...headers(), ...(options.headers || {}) } });
  if (!response.ok) throw Object.assign(new Error(`Supabase ${path} failed: ${response.status}`), { status: response.status });
  if (response.status === 204) return null;
  // PostgREST answers `Prefer: return=minimal` inserts with 201 and no body.
  // Parsing that as JSON reported a saved discovery as a failed check.
  const minimal = /\breturn=minimal\b/.test(String(options.headers?.Prefer || ''));
  if (minimal) return null;
  return response.json();
}

// Retry only transient provider failures. A scheduled check must not treat a
// temporary 429/5xx response as a successful empty search.
export async function fetchResearchProvider(url, options = {}) {
  let lastResponse;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    // New timeout for each attempt; never reuse an already-aborted signal.
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(12_000) });
      if (response.ok) return response;
      lastResponse = response;
      // A rate-limited request must not immediately consume another quota slot.
      // The scheduler will report the failed check instead of an empty result.
      if (response.status < 500) break;
    } catch (error) {
      // Network disconnects and provider timeouts are transient. A second
      // failed attempt still rejects so the watchlist is counted as failed.
      if (attempt === 1) throw error;
    }
  }
  return lastResponse;
}

function researchContactEmail() {
  return String(
    process.env.RESEARCH_CONTACT_EMAIL
    || process.env.VITE_RESEARCH_CONTACT_EMAIL
    || '',
  ).trim();
}

const isoDay = time => new Date(time).toISOString().slice(0, 10);

const plainText = value => String(value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

function crossrefDate(value) {
  const parts = value?.['date-parts']?.[0];
  if (!Array.isArray(parts) || !Number.isInteger(parts[0])) return '';
  return [String(parts[0]), ...parts.slice(1, 3).map(part => String(part).padStart(2, '0'))].join('-');
}

// Relevance order among recently registered articles: sorting Crossref by date
// alone returns works that match only one word of the query, and its publication
// date filter also matches old works. A publisher can register old issues late,
// so check the publication year too.
async function searchCrossref(query) {
  const since = new Date(Date.now() - PAPER_WINDOW_DAYS * DAY_MS);
  const params = new URLSearchParams({
    'query.bibliographic': query,
    rows: '5',
    filter: `from-created-date:${isoDay(since.getTime())},type:journal-article`,
    select: 'DOI,title,abstract,published,container-title',
  });
  const email = researchContactEmail();
  if (email) params.set('mailto', email);
  const response = await fetchResearchProvider(`${CROSSREF_URL}?${params}`);
  if (!response.ok) throw Object.assign(new Error('Crossref request failed.'), { status: response.status });
  const works = await readMonitorProviderRecords(response, 'crossref');
  return works.filter(work => Number(crossrefDate(work.published).slice(0, 4)) >= since.getUTCFullYear()
    && !NOT_A_PAPER.test(plainText(work.title?.[0]))).map(work => {
    const url = `https://doi.org/${work.DOI.toLowerCase()}`;
    return {
      external_id: url,
      type: 'paper',
      title: plainText(work.title?.[0]) || 'Untitled paper',
      summary: plainText(work.abstract).slice(0, 500),
      source: plainText(work['container-title']?.[0]) || 'Crossref',
      source_url: url,
      published_at: crossrefDate(work.published),
      priority: 'medium',
    };
  });
}

// OpenAlex without a key shares one small daily budget per network address, so
// a scheduled check can be refused every day. Use Crossref for that check. If it
// also fails, report the OpenAlex failure.
async function searchPapers(query) {
  try {
    return await searchOpenAlex(query);
  } catch (error) {
    const unavailable = error?.status === 429 || error?.status >= 500
      || error?.name === 'TimeoutError' || error instanceof TypeError
      // A 200 response can still carry an unusable body.
      || error instanceof MonitorProviderResponseError;
    if (!unavailable) throw error;
    try {
      return await searchCrossref(query);
    } catch {
      throw error;
    }
  }
}

// The same paper has a different ID in each index but the same DOI link.
const recordKeys = (userId, record) => [record?.external_id, record?.source_url]
  .filter(Boolean).map(value => `${userId}:${String(value).toLowerCase()}`);

async function searchOpenAlex(query) {
  const params = new URLSearchParams({
    search: query,
    per_page: '5',
    // Sorting by date alone returns placeholder dates years ahead, so every
    // check would see the same unrelated works.
    sort: 'relevance_score:desc',
    filter: `from_publication_date:${isoDay(Date.now() - PAPER_WINDOW_DAYS * DAY_MS)},to_publication_date:${isoDay(Date.now())}`,
  });
  const contactEmail = researchContactEmail();
  if (contactEmail) params.set('mailto', contactEmail);
  const apiKey = String(process.env.OPENALEX_API_KEY || '').trim();
  if (apiKey) params.set('api_key', apiKey);
  const response = await fetchResearchProvider(`${OPENALEX_URL}?${params}`);
  if (!response.ok) throw Object.assign(new Error('OpenAlex request failed.'), { status: response.status });
  const works = await readMonitorProviderRecords(response, 'openalex');
  return works.map(work => ({
    external_id: work.id,
    type: 'paper',
    title: work.title || 'Untitled paper',
    summary: boundedOpenAlexAbstract(work.abstract_inverted_index),
    source: work.primary_location?.source?.display_name || 'OpenAlex',
    source_url: work.doi || work.id,
    published_at: work.publication_date || '',
    priority: 'medium',
  }));
}

function daysUntil(value) {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? Math.ceil((time - Date.now()) / 86_400_000) : null;
}

async function searchGrants(query) {
  const response = await fetchResearchProvider(GRANTS_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ rows: 5, keyword: query, oppStatuses: 'forecasted|posted' }),
  });
  if (!response.ok) throw Object.assign(new Error('Grants.gov request failed.'), { status: response.status });
  const hits = await readMonitorProviderRecords(response, 'grants');
  return hits.map(hit => {
    const remaining = daysUntil(hit.closeDate);
    return {
      external_id: `grants:${hit.id}`,
      type: 'opportunity',
      title: hit.title || 'Untitled opportunity',
      summary: `${hit.agency || hit.agencyName || 'Official funding notice'} · deadline ${hit.closeDate || 'not listed'}`,
      source: 'Grants.gov',
      source_url: `https://www.grants.gov/search-results-detail/${hit.id}`,
      published_at: hit.openDate || '',
      deadline: hit.closeDate || '',
      priority: remaining !== null && remaining >= 0 && remaining <= 45 ? 'high' : 'medium',
    };
  });
}

async function processWatchlist(row, seen) {
  const data = row.data || {};
  const query = String(data.query || '').trim();
  if (data.active === false) return { inserted: 0, notifications: 0 };
  if (!query) {
    // An old active watchlist without a query must not remain permanently
    // first in the oldest-first queue. Mark it invalid and rotate its
    // updated_date via the existing server-side trigger; never fetch upstream.
    await supabase(`watchlists?id=eq.${encodeURIComponent(row.id)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ data: {
        ...data,
        lastCheckedAt: new Date().toISOString(),
        lastCheckStatus: 'invalid_query',
        lastResultCount: 0,
      } }),
    });
    return { inserted: 0, notifications: 0, invalidQuery: true };
  }

  const records = data.type === 'funding program'
    ? await searchGrants(query)
    : await searchPapers(query);
  let inserted = 0;
  let notifications = 0;

  for (const record of records) {
    const keys = recordKeys(row.user_id, record);
    if (keys.some(key => seen.has(key))) continue;
    keys.forEach(key => seen.add(key));
    // Reserve the key within this run so parallel watchlists cannot insert it
    // twice. Undo the reservation if persistence fails so another watchlist
    // can retry instead of treating a failed write as an existing discovery.
    const discovery = {
      watchlistId: row.id,
      watchlistQuery: query,
      watchlistType: data.type || 'topic',
      ...record,
      discoveredAt: new Date().toISOString(),
      evidence: `Scheduled source check from ${record.source}`,
      isNew: true,
    };
    try {
      await supabase('monitoring_discoveries', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ user_id: row.user_id, data: discovery }),
      });
    } catch (error) {
      // A separate cron worker may have inserted the same user/source record
      // first. The database unique index makes that a harmless conflict.
      if (error?.status === 409) continue;
      keys.forEach(key => seen.delete(key));
      throw error;
    }
    inserted += 1;

    if (record.priority === 'high') {
      await supabase('notifications', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          user_id: row.user_id,
          data: {
            title: 'Time-sensitive funding match',
            message: record.title,
            type: 'opportunity',
            priority: 'high',
            source_url: record.source_url,
            read: false,
            createdAt: new Date().toISOString(),
          },
        }),
      });
      notifications += 1;
    }
  }

  await supabase(`watchlists?id=eq.${encodeURIComponent(row.id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ data: {
      ...data,
      lastCheckedAt: new Date().toISOString(),
      lastResultCount: records.length,
      lastCheckStatus: 'success',
      consecutiveFailures: 0,
    } }),
  });
  return { inserted, notifications };
}

export default async function handler(request, response) {
  if (applyCors(request, response, ["GET"])) return;
  if (request.method !== 'GET') return response.status(405).json({ error: 'Method not allowed.' });
  if (!process.env.CRON_SECRET || request.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return response.status(401).json({ error: 'Cron authorization required.' });
  }
  if (!readSupabaseApiConfig().hasServerConfig) {
    return response.status(503).json({ error: 'Scheduled monitoring needs an explicitly configured Supabase project and server key.' });
  }

  // First, so that a failing source cannot leave a confirmed deletion half done.
  await resumeConfirmedDeletions().catch(error => {
    console.error('Confirmed account deletion is still pending', { status: error?.status || null });
  });

  try {
    const [watchlists, discoveries] = await Promise.all([
      // The filter is applied IN PostgREST, before LIMIT. Otherwise inactive
      // old rows occupy the entire page, starving all active subscribers.
      supabase(monitorWatchlistsQuery()),
      supabase('monitoring_discoveries?select=user_id,data&order=created_date.desc&limit=5000'),
    ]);
    const seen = new Set((discoveries || []).flatMap(row => recordKeys(row.user_id, row.data)));
    let inserted = 0;
    let notifications = 0;
    let failed = 0;
    let checked = 0;
    let invalidQueries = 0;
    const failedWatchlistIds = [];

    for (let index = 0; index < watchlists.length; index += 5) {
      const batch = watchlists.slice(index, index + 5).filter(row => row.data?.active !== false);
      checked += batch.length;
      const results = await Promise.allSettled(batch.map(row => processWatchlist(row, seen)));
      for (const [position, result] of results.entries()) {
        if (result.status === 'fulfilled') {
          inserted += result.value.inserted;
          notifications += result.value.notifications;
          if (result.value.invalidQuery) invalidQueries += 1;
          continue;
        }
        failed += 1;
        const row = batch[position];
        failedWatchlistIds.push(row.id);
        console.error('Watchlist monitoring failed', {
          watchlistId: row.id,
          status: result.reason?.status || null,
          // Our own fixed code or the error class; never upstream text.
          reason: result.reason?.code || result.reason?.name || null,
        });
        // Persist failure state for the next scheduler run and the owner UI.
        // Never store upstream exception text, which may include sensitive URLs.
        try {
          await supabase(`watchlists?id=eq.${encodeURIComponent(row.id)}`, {
            method: 'PATCH',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify({ data: {
              ...row.data,
              lastFailedAt: new Date().toISOString(),
              lastCheckStatus: 'failed',
              consecutiveFailures: Number(row.data?.consecutiveFailures || 0) + 1,
            } }),
          });
        } catch (persistError) {
          console.error('Could not persist watchlist failure status', {
            watchlistId: row.id,
            status: persistError?.status || null,
          });
        }
      }
    }

    let scheduledWorkflows = { created: 0, skipped: 0, failed: 1 };
    try {
      scheduledWorkflows = await supabase('rpc/run_scheduled_workflows', {
        method: 'POST',
        body: JSON.stringify({ p_today: isoDay(Date.now()) }),
      });
    } catch (error) {
      console.error('Scheduled workflow run failed', { status: error?.status || null });
    }

    // Return a retryable failure to the scheduler whenever any watchlist
    // failed. Successfully persisted discoveries remain saved and subsequent
    // invocations safely skip them via the database uniqueness constraint.
    let dailyBriefings = { checked: 0, created: 0, skipped: 0, failed: 0, failures: [] };
    try {
      // The helper accepts an injectable Supabase transport; keep the API handler's
      // existing transport shape local to this boundary.
      // @ts-ignore -- JavaScript declaration inference cannot express the injected transport.
      dailyBriefings = await runDailyBriefings({ supabase });
    } catch (error) {
      console.error('Daily EYRA briefing run failed', { status: error?.status || null });
      dailyBriefings = { checked: 0, created: 0, skipped: 0, failed: 1, failures: [{ status: error?.status || null }] };
    }

    return response.status(failed > 0 ? 503 : 200).json({
      checked,
      skipped: watchlists.length - checked,
      failed_watchlist_ids: failedWatchlistIds,
      inserted,
      notifications,
      failed,
      invalid_queries: invalidQueries,
      partial_failure: failed > 0,
      daily_briefings: dailyBriefings,
      scheduled_workflows: scheduledWorkflows,
      completed_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Scheduled monitoring failed', { status: error?.status || null });
    return response.status(500).json({ error: 'Scheduled monitoring failed.' });
  }
}

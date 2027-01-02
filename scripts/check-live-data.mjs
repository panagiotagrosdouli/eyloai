#!/usr/bin/env node
// Daily check that the live site still returns results, not only HTTP 200.
// Reads public endpoints and the official funding sources. No sign-in, no writes.
import { pathToFileURL } from 'node:url';

const TIMEOUT_MS = 25_000;
const PAPER_SOURCES = ['openalex_works', 'crossref', 'europe_pmc', 'arxiv', 'semantic_scholar'];

/** Number of records in one discovery response. */
export function paperCount(provider, text) {
  if (provider === 'arxiv') return (text.match(/<entry[\s>]/g) || []).length;
  const body = JSON.parse(text);
  const rows = { openalex_works: body.results, crossref: body.message?.items, europe_pmc: body.resultList?.result, semantic_scholar: body.data }[provider];
  return Array.isArray(rows) ? rows.length : 0;
}

/** Free indexes refuse some requests, so papers fail only when fewer than two sources answer. */
export function paperVerdict(results) {
  const working = results.filter(result => result.count > 0).length;
  const detail = results.map(result => `${result.provider}: ${result.count > 0 ? result.count : result.reason || 'no results'}`).join(', ');
  return { ok: working >= 2, detail };
}

export function jobsVerdict(body) {
  const count = Array.isArray(body?.items) ? body.items.length : 0;
  const failed = body?.failed_sources || [];
  const stale = body?.remotive_snapshot_is_stale !== false || !body?.remotive_snapshot_retrieved_at;
  return {
    ok: count > 0 && !stale,
    detail: `${count} listings, remote jobs snapshot ${stale ? 'missing or older than 48 hours' : 'up to date'}${failed.length ? `, unavailable: ${failed.join(', ')}` : ''}`,
  };
}

async function get(base, path) {
  const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

async function checkPapers(base) {
  const results = [];
  for (const provider of PAPER_SOURCES) {
    try {
      const text = await get(base, `/api/discovery?provider=${provider}&q=robot%20navigation&limit=3`);
      results.push({ provider, count: paperCount(provider, text) });
    } catch (error) {
      results.push({ provider, count: 0, reason: error.message });
    }
  }
  return paperVerdict(results);
}

// Funding search needs a signed-in user on the site, so run its own source code here.
async function checkEuCalls() {
  const { searchEuCalls } = await import('../api/opportunities.js');
  const { items } = await searchEuCalls('artificial intelligence', 10);
  const open = items.filter(item => item.status === 'Open').length;
  return { ok: open > 0, detail: `${open} open calls of ${items.length}` };
}

async function checkGrants() {
  const response = await fetch('https://api.grants.gov/v1/api/search2', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ rows: 5, keyword: 'artificial intelligence', oppStatuses: 'forecasted|posted' }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const count = (await response.json())?.data?.oppHits?.length || 0;
  return { ok: count > 0, detail: `${count} opportunities` };
}

async function main() {
  const base = new URL(process.argv[2] || 'https://eyloai.vercel.app').origin;
  const checks = {
    'AI and daily monitoring configured': async () => {
      const body = JSON.parse(await get(base, '/api/capabilities'));
      return { ok: body.ai === true && body.scheduled_monitoring === true, detail: `ai ${body.ai}, monitoring ${body.scheduled_monitoring}` };
    },
    'Paper search': () => checkPapers(base),
    'Job listings': async () => jobsVerdict(JSON.parse(await get(base, '/api/general-jobs'))),
    'EU funding calls': checkEuCalls,
    'US grants': checkGrants,
  };
  let failed = false;
  for (const [label, check] of Object.entries(checks)) {
    let result;
    // One retry, so that a brief network fault does not raise an alert.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (attempt) await new Promise(resolve => setTimeout(resolve, 20_000));
      result = await check().catch(error => ({ ok: false, detail: error.message }));
      if (result.ok) break;
    }
    failed ||= !result.ok;
    console.log(`${result.ok ? 'PASS' : 'FAIL'} ${label}: ${result.detail}`);
  }
  console.log('NOTE: Signed-in pages, EYRA answers and each watchlist run are not covered.');
  process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

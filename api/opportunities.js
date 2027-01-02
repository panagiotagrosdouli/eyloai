import { fundingDateSignals, fundingDaysUntil } from '../src/lib/funding-deadline.mjs';
import { grantsSearchRows, euSearchRows } from '../src/lib/funding-provider-envelope.mjs';
import { isSafeFundingSourceUrl } from '../src/lib/funding-comparison.mjs';
import { plainText } from '../src/lib/remotive-feed.mjs';
import { applyCors } from '../src/lib/api-cors.mjs';
import { readSupabaseApiConfig } from '../server/supabase-config.mjs';
const GRANTS_SEARCH_URL = 'https://api.grants.gov/v1/api/search2';
const GRANTS_DETAIL_URL = 'https://api.grants.gov/v1/api/fetchOpportunity';
const EU_SEARCH_URL = 'https://api.tech.ec.europa.eu/search-api/prod/rest/search?apiKey=SEDIA&text=';
// The portal's own submission-status filter: 31094502 is "Open for submission".
const EU_STATUS = { '31094501': 'Forthcoming', '31094502': 'Open', '31094503': 'Closed' };
const MAX_QUERY_LENGTH = 240;
const MAX_RESULTS = 15;

async function authenticate(authorization) {
  if (!authorization?.startsWith('Bearer ')) return false;
  const config = readSupabaseApiConfig();
  if (!config.hasPublicConfig) return false;

  const authResponse = await fetch(`${config.url}/auth/v1/user`, {
    headers: { authorization, apikey: config.publicKey },
    signal: AbortSignal.timeout(8_000),
  });
  return authResponse.ok;
}

// Grants.gov writes the word "none" when a notice states no amount.
const statedAmount = value => {
  const amount = plainText(value || '');
  return /\d/.test(amount) ? amount : '';
};

function moneyRange(record = {}) {
  const floor = statedAmount(record.awardFloorFormatted) || statedAmount(record.awardFloor);
  const ceiling = statedAmount(record.awardCeilingFormatted) || statedAmount(record.awardCeiling);
  if (floor && ceiling && floor !== ceiling) return `$${floor} – $${ceiling}`;
  if (ceiling) return `Up to $${ceiling}`;
  if (floor) return `From $${floor}`;
  return '';
}

async function fetchGrantDetail(hit) {
  try {
    const detailResponse = await fetch(GRANTS_DETAIL_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ opportunityId: Number(hit.id) }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!detailResponse.ok) throw new Error(`Detail request failed: ${detailResponse.status}`);
    const detailPayload = await detailResponse.json();
    const detail = detailPayload?.data || {};
    const record = detail.synopsis || detail.forecast || {};
    const eligibility = (record.applicantTypes || []).map((item) => item.description).filter(Boolean);
    const instruments = (record.fundingInstruments || []).map((item) => item.description).filter(Boolean);
    const deadline = hit.closeDate || detail.originalDueDateDesc || record.responseDateDesc || '';
    const openDate = hit.openDate || record.postingDate || '';
    const status = hit.oppStatus || '';

    return {
      id: String(hit.id),
      source_id: hit.number || detail.opportunityNumber || String(hit.id),
      title: hit.title || detail.opportunityTitle || 'Untitled opportunity',
      type: instruments.some((item) => /cooperative/i.test(item)) ? 'call' : 'grant',
      description: plainText(record.synopsisDesc || record.forecastDesc || ''),
      eligibility: eligibility.join('; '),
      amount: moneyRange(record),
      deadline,
      open_date: openDate,
      status,
      agency: hit.agency || hit.agencyName || record.agencyName || detail.agencyDetails?.agencyName || '',
      instruments,
      categories: (record.fundingActivityCategories || []).map((item) => item.description).filter(Boolean),
      source: 'Grants.gov',
      source_url: `https://www.grants.gov/search-results-detail/${hit.id}`,
      ...fundingDateSignals({ deadline, open_date: openDate, status, source: 'Grants.gov' }),
      retrieved_at: new Date().toISOString(),
    };
  } catch {
    return {
      id: String(hit.id),
      source_id: hit.number || String(hit.id),
      title: hit.title || 'Untitled opportunity',
      type: 'grant',
      description: '',
      eligibility: '',
      amount: '',
      deadline: hit.closeDate || '',
      open_date: hit.openDate || '',
      status: hit.oppStatus || '',
      agency: hit.agency || hit.agencyName || '',
      instruments: [],
      categories: [],
      source: 'Grants.gov',
      source_url: `https://www.grants.gov/search-results-detail/${hit.id}`,
      ...fundingDateSignals({ deadline: hit.closeDate, open_date: hit.openDate, status: hit.oppStatus, source: 'Grants.gov' }),
      retrieved_at: new Date().toISOString(),
    };
  }
}

function euText(value) {
  if (typeof value === 'string') {
    const clean = plainText(value);
    if (clean.startsWith('[')) {
      try { return euText(JSON.parse(clean)); } catch { /* Keep the source string when it is not JSON. */ }
    }
    return clean;
  }
  if (typeof value === 'number') return plainText(String(value));
  if (Array.isArray(value)) return value.map(euText).filter(Boolean).join('; ');
  if (value && typeof value === 'object') {
    return Object.entries(value)
      .map(([key, item]) => {
        const text = euText(item);
        return text ? `${plainText(key)}: ${text}` : '';
      })
      .filter(Boolean)
      .join('; ');
  }
  return '';
}

/** A two-stage or multi-cut-off topic lists several dates; show the next one. */
function nextDeadline(value) {
  const dated = (Array.isArray(value) ? value : [value])
    .filter(item => typeof item === 'string')
    .map(item => ({ item, days: fundingDaysUntil(item) })).filter(({ days }) => days !== null)
    .sort((left, right) => left.days - right.days);
  const next = (dated.find(({ days }) => days >= 0) || dated.at(-1))?.item || '';
  // The portal stores midnight as a full timestamp. Show the calendar date only.
  return next.replace(/T00:00:00(?:\.0+)?(?:Z|[+-]00:?00)$/, '');
}

function euCall(item) {
  // SEDIA has changed field casing between portal releases. Keep source facts
  // and links verbatim where possible; unknown fields remain explicitly empty.
  const data = item?.metadata || (item?.content && typeof item.content === 'object' ? item.content : {}) || {};
  const read = (...keys) => {
    for (const key of keys) {
      const value = data[key] ?? item?.[key];
      const text = euText(value);
      if (text) return text;
    }
    return '';
  };
  const identifier = read('identifier', 'callIdentifier', 'topicIdentifier', 'reference');
  // Never create a record identity from a generic directory URL or untrusted link.
  const stableIdentifier = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/.test(identifier) ? identifier : '';
  const providerId = read('id');
  const providerUrl = read('webLink', 'callUrl');
  const fallbackId = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/.test(providerId) ? providerId : '';
  const sourceUrl = stableIdentifier
    ? `https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/topic-details/${encodeURIComponent(stableIdentifier)}`
    : isSafeFundingSourceUrl(providerUrl) && /^https:\/\/ec\.europa\.eu\/info\/funding-tenders\/opportunities\/portal\/screen\/opportunities\/topic-details\/[A-Za-z0-9._-]+\/?$/.test(providerUrl) ? providerUrl : '';
  if ((!stableIdentifier && !fallbackId) || !sourceUrl) return null;
  const rawStatus = read('status');
  const status = EU_STATUS[rawStatus] || rawStatus || 'Unknown';
  const title = read('title', 'callTitle', 'topicTitle') || euText(item?.content) || 'Untitled EU funding opportunity';
  const programme = read('programmeName', 'programme') || (/^HORIZON/i.test(identifier) ? 'Horizon Europe' : 'European Commission');
  const deadline = nextDeadline(data.deadlineDate ?? item?.deadlineDate) || read('deadlineDate', 'deadline', 'submissionDeadline');
  const openDate = read('openingDate', 'openDate', 'publicationDate');
  return {
    id: `eu:${stableIdentifier || fallbackId}`,
    source_id: stableIdentifier || fallbackId,
    title,
    type: 'call',
    description: read('description', 'objective', 'scope', 'summary') || euText(item?.summary),
    eligibility: read('eligibility', 'eligibleApplicants', 'eligibleBeneficiaries', 'conditions'),
    amount: read('budget', 'topicBudget', 'maxGrantAmount', 'callBudget'),
    deadline,
    open_date: openDate,
    ...fundingDateSignals({ deadline, open_date: openDate, status }),
    status,
    agency: programme,
    country: read('country', 'geographicalZone', 'countries'),
    categories: [read('keywords', 'subject', 'programmeDivision')].filter(Boolean),
    source: 'EU Funding & Tenders Portal',
    source_url: sourceUrl,
    retrieved_at: new Date().toISOString(),
  };
}

export async function searchEuCalls(query, limit) {
  const form = new FormData();
  form.append('query', new Blob([JSON.stringify({
    bool: { must: [{ terms: { type: ['1'] } }, { terms: { status: ['31094502', '31094501'] } }] },
  })], { type: 'application/json' }), 'query.json');
  // One record per topic: each translation would repeat the same identifier.
  form.append('languages', new Blob([JSON.stringify(['en'])], { type: 'application/json' }), 'languages.json');
  const url = `${EU_SEARCH_URL}${encodeURIComponent(query)}&pageSize=${Math.min(50, limit * 2)}&pageNumber=1&sortBy=relevance`;
  const result = await fetch(url, { method: 'POST', body: form, signal: AbortSignal.timeout(12_000) });
  if (!result.ok) throw new Error(`EU Portal request failed: ${result.status}`);
  const payload = await result.json();
  const raw = euSearchRows(payload);
  const mapped = raw.map(euCall);
  // A nonempty response with no safely identified calls is not a successful empty search.
  if (raw.length && mapped.every(call => !call)) throw new Error('EU portal records lacked a verifiable identifier and official topic link.');
  const counts = new Map();
  for (const call of mapped) if (call) counts.set(call.id, (counts.get(call.id) || 0) + 1);
  const unique = mapped.filter(call => call && counts.get(call.id) === 1);
  // The portal still lists some past topics as forthcoming. Nobody can apply to them.
  const items = unique.filter(call => !(fundingDaysUntil(call.deadline) < 0))
    .sort((left, right) => Number(right.status === 'Open') - Number(left.status === 'Open'));
  // Surface partial provider records explicitly rather than quietly claiming completeness.
  return { items: items.slice(0, limit), partial: unique.length !== raw.length };
}

export default async function handler(request, response) {
  if (applyCors(request, response, ["GET"])) return;
  // Funding results are authenticated and provider failures must never be
  // cached as a public response by an intermediary.
  response.setHeader('Cache-Control', 'private, no-store');
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'Method not allowed.' });
  }

  if (!readSupabaseApiConfig().hasPublicConfig) {
    return response.status(503).json({
      error: 'Funding search is awaiting verified authentication configuration.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
  }

  try {
    if (!(await authenticate(request.headers.authorization))) {
      return response.status(401).json({ error: 'Authentication required.' });
    }

    const query = String(request.query?.q || '').trim().slice(0, MAX_QUERY_LENGTH);
    if (!query) return response.status(400).json({ error: 'A funding search query is required.' });

    const requestedLimit = Number(request.query?.limit || 12);
    const limit = Math.min(MAX_RESULTS, Math.max(1, Number.isFinite(requestedLimit) ? requestedLimit : 12));

    const providers = await Promise.allSettled([
      fetch(GRANTS_SEARCH_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        rows: limit,
        keyword: query,
        oppStatuses: 'forecasted|posted',
      }),
      signal: AbortSignal.timeout(12_000),
      }).then(async (r) => {
        if (!r.ok) throw new Error(`Grants.gov request failed: ${r.status}`);
        const payload = await r.json();
        return Promise.all(grantsSearchRows(payload).slice(0, limit).map(fetchGrantDetail));
      }),
      searchEuCalls(query, limit),
    ]);
    const items = [...(providers[0].status === 'fulfilled' ? providers[0].value : []), ...(providers[1].status === 'fulfilled' ? providers[1].value.items : [])];
    const sources = providers.flatMap((result, index) => result.status === 'fulfilled' ? [index === 0 ? 'Grants.gov' : 'EU Funding & Tenders Portal'] : []);
    if (!sources.length) return response.status(502).json({ error: 'Official funding sources are temporarily unavailable.' });
    const failures = providers.filter((result) => result.status === 'rejected').length;

    response.setHeader('Cache-Control', 'private, max-age=300');
    return response.status(200).json({
      query,
      source: sources.join(' + '),
      source_url: 'https://www.grants.gov/search-grants',
      retrieved_at: new Date().toISOString(),
      hit_count: items.length,
      unavailable_sources: providers.flatMap((result, index) => result.status === 'rejected' ? [index === 0 ? 'Grants.gov' : 'EU Funding & Tenders Portal'] : []),
      partial_results: failures > 0 || (providers[1].status === 'fulfilled' && providers[1].value.partial),
      items,
    });
  } catch (error) {
    console.error('Funding search error', {
      message: error instanceof Error ? error.message : 'Unknown error',
    });
    return response.status(500).json({ error: 'Funding search is temporarily unavailable.' });
  }
}

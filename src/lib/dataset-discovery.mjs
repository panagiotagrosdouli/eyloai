const LIMIT = 12;
// Keep interactive pagination bounded; never follow provider-supplied links.
export const DATASET_MAX_PAGES = 100;
const validPage = page => Number.isSafeInteger(page) && page >= 1 && page <= DATASET_MAX_PAGES;
const DOI = /^10\.\d{4,9}\/[A-Z0-9._;()/:+-]+$/i;
const clean = (value, max = 500) => typeof value === 'string' ? value.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,max) : '';

export function buildDatasetSearchUrl(query, page = 1) {
  if (!validPage(page)) throw new Error('Unsupported dataset search page.');
  if (typeof query !== 'string' || !query.trim() || query.length > 200) throw new Error('Enter a public search query of 1–200 characters.');
  return 'https://api.datacite.org/dois?query=' + encodeURIComponent(query.trim()) + '&resource-type-id=dataset&page%5Bsize%5D=' + LIMIT + (page > 1 ? '&page%5Bnumber%5D=' + page : '');
}

export function parseDatasetDiscovery(payload) {
  if (!Array.isArray(payload?.data) || payload.data.length > LIMIT) throw new Error('Unexpected DataCite metadata response.');
  const mapped = [];
  for (const row of payload.data) {
    const a = row?.attributes;
    const doi = typeof a?.doi === 'string' ? a.doi.trim().toLowerCase() : '';
    if (row?.id !== undefined && (typeof row.id !== 'string' || row.id.trim().toLowerCase() !== doi)) continue;
    if (row?.type !== 'dois' || a?.types?.resourceTypeGeneral !== 'Dataset' || !DOI.test(doi) || doi.length > 300 || doi.split('/').some(part => part === '.' || part === '..') || (a.state != null && a.state !== 'findable')) continue;
    const title = Array.isArray(a.titles) ? a.titles.map(item => clean(item?.title)).find(Boolean) : '';
    if (!title) continue;
    const creators = Array.isArray(a.creators) ? a.creators.slice(0,8).map(item=>clean(item?.name,150)).filter(Boolean) : [];
    const rights = Array.isArray(a.rightsList) ? a.rightsList.slice(0,8).map(item=>clean(item?.rights || item?.rightsIdentifier,200)).filter(Boolean) : [];
    mapped.push({ doi, title, creators, publisher: clean(a.publisher,200), year: Number.isSafeInteger(a.publicationYear) && a.publicationYear>=1000 && a.publicationYear<=9999 ? a.publicationYear : null, rights, url: 'https://doi.org/' + doi });
  }
  const counts = new Map();
  for (const item of mapped) counts.set(item.doi,(counts.get(item.doi)||0)+1);
  const items = mapped.filter(item=>counts.get(item.doi)===1);
  if (payload.data.length && !items.length) throw new Error('No returned record had an unambiguous dataset identity.');
  return { items, partial: items.length!==payload.data.length };
}

/** Read documented DataCite pagination fields without trusting next-link URLs.
 * Missing metadata does not establish that the current page is the last one.
 */
export function parseDatasetPage(payload, page = 1) {
  if (!validPage(page)) throw new Error('Unsupported dataset search page.');
  const result = parseDatasetDiscovery(payload);
  const meta = payload?.meta;
  if (meta?.page !== undefined && meta.page !== page) throw new Error('DataCite returned a different page.');
  const total = meta?.total;
  const totalPages = meta?.totalPages;
  const known = meta?.page === page && Number.isSafeInteger(total) && total >= 0
    && Number.isSafeInteger(totalPages) && totalPages >= 0
    && (total === 0 ? totalPages <= 1 : totalPages === Math.ceil(total / LIMIT))
    && (payload.data.length === 0 || (page <= totalPages && (page - 1) * LIMIT + payload.data.length <= total));
  // An unknown later page cannot be confidently attributed to the requested page.
  if (page > 1 && !known) throw new Error('DataCite pagination metadata is unavailable or inconsistent.');
  return {
    ...result, page, total: known ? total : null, totalPages: known ? totalPages : null,
    hasPrevious: page > 1, hasNext: known && page < totalPages && page < DATASET_MAX_PAGES,
    pageLimitReached: known && page === DATASET_MAX_PAGES && totalPages > page,
  };
}

/** Direct, explicit public metadata request. No account token, project or dataset file is included.
 * @param {string} query
 * @param {{signal?: AbortSignal, fetcher?: typeof fetch, page?: number}} [options]
 */
export async function searchPublicDatasets(query, { signal, fetcher = globalThis.fetch, page = 1 } = {}) {
  const url = buildDatasetSearchUrl(query, page);
  const response = await fetcher(url, { signal, credentials:'omit', referrerPolicy:'no-referrer', redirect:'error', cache:'no-store', headers:{accept:'application/vnd.api+json'} });
  if (!response.ok) throw new Error('DataCite search unavailable (' + response.status + ').');
  if (!response.body) throw new Error('DataCite metadata response body is unavailable.');
  // Bound decoded response bytes before buffering, including when Content-Length
  // is absent or describes compressed transfer bytes rather than the body.
  const limit = 2_000_000;
  const bytes = new Uint8Array(limit);
  const reader = response.body.getReader();
  let length = 0;
  let completed = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) { completed = true; break; }
      if (!(value instanceof Uint8Array)) throw new Error('Unexpected metadata response chunk.');
      if (value.byteLength > limit - length) throw new Error('Metadata response exceeded the browser byte limit.');
      bytes.set(value, length);
      length += value.byteLength;
    }
  } finally {
    if (!completed) void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length));
  return parseDatasetPage(JSON.parse(raw), page);
}

// Freely licensed photographs from Wikimedia Commons. A person is matched only by their own
// ORCID and a university only by its ROR identifier, never by name, so a namesake's face
// cannot appear. A university without a photograph shows its own logo; a person shows initials.
const SPARQL = 'https://query.wikidata.org/sparql';
const ORCID = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;
const ROR = /^0[a-z0-9]{8}$/;
const BATCH = 50;

/** @returns {{ src: string, page: string } | null} */
export function commonsPhoto(value, width) {
  let url;
  try { url = new URL(String(value || '')); } catch { return null; }
  if (url.hostname !== 'commons.wikimedia.org') return null;
  const title = url.searchParams.get('title') || decodeURIComponent(url.pathname);
  const name = title.match(/Special:(?:FilePath|Redirect\/file)\/(.+)$/)?.[1]?.replaceAll('_', ' ').trim();
  if (!name || !/\.(?:jpe?g|png|webp|tiff?|svg)$/i.test(name)) return null;
  const file = encodeURIComponent(name);
  return { src: `https://commons.wikimedia.org/wiki/Special:FilePath/${file}?width=${width}`, page: `https://commons.wikimedia.org/wiki/File:${file}` };
}

export const normalizeRor = value => {
  const id = String(value || '').trim().replace(/^https?:\/\/ror\.org\//i, '').toLowerCase();
  return ROR.test(id) ? id : '';
};

// Cards ask one by one; their requests travel together.
function batchedLookup({ property, valid, width, logos = false }) {
  const known = new Map();
  const waiting = new Map();
  let timer = null;
  const flush = async () => {
    timer = null;
    const batch = [...waiting].slice(0, BATCH);
    for (const [id] of batch) waiting.delete(id);
    if (waiting.size) timer = setTimeout(flush, 0);
    const query = `SELECT ?id ?image ?logo WHERE { VALUES ?id { ${batch.map(([id]) => `"${id}"`).join(' ')} } ?item wdt:${property} ?id . ${logos ? 'OPTIONAL { ?item wdt:P18 ?image } OPTIONAL { ?item wdt:P154 ?logo }' : '?item wdt:P18 ?image .'} }`;
    const found = new Map();
    let complete = false;
    try {
      const response = await fetch(`${SPARQL}?format=json&query=${encodeURIComponent(query)}`, { headers: { accept: 'application/sparql-results+json' }, signal: AbortSignal.timeout(10_000) });
      if (response.ok) {
        for (const row of (await response.json())?.results?.bindings || []) {
          const photo = commonsPhoto(row.image?.value, width);
          const logo = photo ? null : commonsPhoto(row.logo?.value, width);
          if ((photo || logo) && !found.has(row.id?.value)) found.set(row.id.value, photo || { ...logo, logo: true });
        }
        complete = true;
      }
    } catch { /* Photographs are optional. The page is complete without them. */ }
    for (const [id, request] of batch) {
      if (!complete) known.delete(id);
      request.resolve(found.get(id) || null);
    }
  };
  return value => {
    const id = String(value || '').trim().replace(/^https?:\/\/(?:orcid|ror)\.org\//i, '');
    if (!valid.test(id)) return Promise.resolve(null);
    if (!known.has(id)) {
      known.set(id, new Promise(resolve => { waiting.set(id, { resolve }); }));
      timer ??= setTimeout(flush, 40);
    }
    return known.get(id);
  };
}

export const findPortrait = batchedLookup({ property: 'P496', valid: ORCID, width: 250 });
export const findCampus = batchedLookup({ property: 'P6782', valid: ROR, width: 500, logos: true });

/** Remotive serves each employer's logo beside its listing. */
export const jobLogo = id => {
  const number = String(id || '').match(/^remotive-(\d+)$/)?.[1];
  return number ? `https://remotive.com/job/${number}/logo` : '';
};

/**
 * OpenAlex's general author search also matches affiliation text, so "curie"
 * returns people who work at a Curie institute and hides people named Curie.
 * Latin-script queries search the name itself. Other scripts keep the general
 * search, which also knows alternative spellings.
 */
export function authorSearchParams(query, country = '') {
  const text = String(query || '').trim();
  const filters = country ? [`last_known_institutions.country_code:${country}`] : [];
  // Commas, pipes, colons and exclamation marks are filter syntax.
  const name = text.replace(/[,|:!"]+/g, ' ').replace(/\s+/g, ' ').trim();
  const latin = Boolean(name) && !/[^\u0000-\u024f\u1e00-\u1eff\u2010-\u2019]/.test(name);
  if (latin) filters.unshift(`display_name.search:${name}`);
  return { ...(latin ? {} : { search: text }), ...(filters.length ? { filter: filters.join(',') } : {}) };
}

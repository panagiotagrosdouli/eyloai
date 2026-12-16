/**
 * Explicit saved research interests and recent search terms, not retrieved papers.
 * @param {{ interests?: unknown, searches?: unknown }} [input]
 */
export function deriveResearchSearchSuggestions({ interests, searches } = {}) {
  const values = [
    ...(Array.isArray(interests) ? interests : typeof interests === 'string' ? interests.split(/[,;\n]/) : []).map(value => ({ value, reason: 'Saved research interest' })),
    ...(Array.isArray(searches) ? searches : []).map(item => ({ value: item?.query, reason: 'Recent search' })),
  ];
  const seen = new Set();
  const suggestions = [];
  for (const { value, reason } of values) {
    if (typeof value !== 'string') continue;
    // Bound by Unicode code points, so truncation cannot split a surrogate pair.
    const query = Array.from(value.replace(/\s+/g, ' ').trim()).slice(0, 180).join('').trim();
    if (query.length < 3 || /[\u0000-\u001f\u007f]/.test(query)) continue;
    const key = query.toLowerCase();
    if (seen.has(key)) continue;
    let href;
    try { href = '/workspace/literature-search?q=' + encodeURIComponent(query); }
    catch { continue; } // A malformed saved string must not hide valid suggestions.
    seen.add(key);
    suggestions.push({ query, reason, href });
    if (suggestions.length === 5) break;
  }
  return suggestions;
}

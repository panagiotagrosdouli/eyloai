function literalSourceText(value) {
  // Keep the existing tolerance for surrounding ordinary spaces, but never
  // coerce metadata or let URL parsing repair control characters/backslashes.
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f\\]/.test(value)) return '';
  const text = value.replace(/^ +| +$/g, '');
  return /\s/u.test(text) ? '' : text;
}

function validDoi(value) {
  const doi = literalSourceText(value).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
  if (!/^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$/i.test(doi)) return '';
  // Dot segments would be removed by URL navigation, changing the DOI.
  return doi.split('/').some(segment => segment === '.' || segment === '..') ? '' : doi;
}

/** Return a navigable scholarly URL only for credential-free HTTPS links or valid DOI metadata. */
export function safeResearchSourceUrl(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return '';
  const text = literalSourceText(source.url);
  if (/^https:\/\/[^/?#]/i.test(text)) {
    try {
      const url = new URL(text);
      if (url.protocol === 'https:' && url.hostname && !url.username && !url.password) return url.href;
    } catch { /* use DOI metadata only when its format is valid */ }
  }
  const doi = validDoi(source.doi);
  return doi ? `https://doi.org/${doi}` : '';
}

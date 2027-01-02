import { apiUrl } from './api-url.js';
import { normalizeDoi } from './citation-verification.mjs';
import { citationMetadataFromCrossref } from './paper-citations.mjs';
import { fetchScholarlyWithDeadline } from './scholarly-fetch-deadline.mjs';

/** Publisher-registered details for one DOI, or null when Crossref has no such record. */
export async function fetchCitationMetadata(value, options = {}) {
  const doi = normalizeDoi(String(value || ''));
  if (!doi) return null;
  const response = await fetchScholarlyWithDeadline(apiUrl(`/api/discovery?${new URLSearchParams({ provider: 'crossref', doi })}`), options);
  if (!response.ok) return null;
  return citationMetadataFromCrossref((await response.json())?.message, doi);
}

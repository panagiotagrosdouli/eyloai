const textKey = value => String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
let unmatchedRecordSequence = 0;
export function scholarlyDoi(value) {
  let doi = String(value || '').trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
  try { doi = decodeURIComponent(doi); } catch { /* Opaque malformed encodings are not repaired by guessing. */ }
  return /^10\.\d{4,9}\/\S+$/i.test(doi) ? doi.toLowerCase() : '';
}
const hasSummary = value => typeof value === 'string' && Boolean(value.trim());
function sourceRecord(paper) {
  const provider = String(paper.source_index || paper.source || '').slice(0, 100);
  if (!provider) return [];
  let record_url = '';
  try {
    const url = new URL(paper.url);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) record_url = url.href;
  } catch { /* A provider label alone is not a verified link. */ }
  return [{ provider, record_url }];
}

function identityFor(paper) {
  const doi = scholarlyDoi(paper.doi) || scholarlyDoi(paper.url);
  if (doi) return { key: `doi:${doi}`, basis: 'doi', doi };

  const title = textKey(paper.title);
  const authors = textKey(paper.authors).split(' ').filter(author => author !== 'and').join(' ');
  const year = String(paper.year ?? '').trim();
  if (title && authors && /^\d{4}$/.test(year)) {
    return { key: `title:${title}|year:${year}|authors:${authors}`, basis: 'title_author_year_metadata' };
  }

  const providerId = String(paper.id ?? '').trim();
  if (providerId) {
    let provider = String(paper.source_index || '').trim().toLowerCase();
    if (!provider) {
      try { provider = new URL(providerId).hostname.toLowerCase(); } catch { /* Use the supplied source label below. */ }
    }
    provider ||= String(paper.source || 'unknown').trim().toLowerCase();
    return { key: `provider-id:${provider}:${providerId}`, basis: 'provider_record_id', warning: true };
  }

  // A record URL is a stable identity only for that provider record. Do not
  // infer DOI identity from arbitrary URL path fragments.
  const recordUrl = sourceRecord(paper)[0]?.record_url;
  if (recordUrl) return { key: `provider-url:${recordUrl}`, basis: 'provider_record_url', warning: true };

  // With insufficient metadata there is no defensible cross-provider key.
  // Keep the row separate; a process-unique key also avoids UI/list collisions.
  unmatchedRecordSequence += 1;
  return {
    key: `unmatched:${unmatchedRecordSequence}`,
    basis: 'insufficient_metadata',
    warning: true,
  };
}

/** Preserve provider provenance without converting co-indexing into independent studies. */
export function mergeScholarlyRecords(records) {
  const unique = new Map();
  for (const paper of records) {
    const identity = identityFor(paper);
    const { key, basis, doi } = identity;
    const provenance = sourceRecord(paper);
    const existing = unique.get(key);
    if (!existing) {
      unique.set(key, { ...paper, _dedupeKey: key, identity_basis: basis,
        ...(identity.warning ? { identity_warning: true } : {}),
        indexed_by: provenance.map(source => source.provider), source_records: provenance,
        summary_source: hasSummary(paper.summary) ? (provenance[0]?.provider || '') : '' });
      continue;
    }
    for (const source of provenance) {
      if (!existing.source_records.some(item => item.provider === source.provider && item.record_url === source.record_url)) existing.source_records.push(source);
      if (!existing.indexed_by.includes(source.provider)) existing.indexed_by.push(source.provider);
    }
    const sameTitle = textKey(existing.title) === textKey(paper.title);
    if (!sameTitle) existing.metadata_conflict = true;
    // Only fill a missing abstract for matching DOI AND title. Never splice
    // abstracts, overwrite conflicting text, or enrich a title-only identity.
    if (doi && sameTitle && !hasSummary(existing.summary) && hasSummary(paper.summary)) {
      existing.summary = paper.summary;
      existing.summary_source = provenance[0]?.provider || '';
    }
  }
  return [...unique.values()];
}

const textKey = value => String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
let unmatchedRecordSequence = 0;
export function scholarlyDoi(value) {
  let doi = String(value || '').trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
  try { doi = decodeURIComponent(doi); } catch { /* Opaque malformed encodings are not repaired by guessing. */ }
  // Reject invisible control characters, including percent-decoded controls.
  // Syntax validation does not establish registration or resolvability.
  return !/[\p{Cc}\p{Cf}]/u.test(doi) && /^10\.\d{4,9}\/\S+$/i.test(doi) ? doi.toLowerCase() : '';
}
const ARXIV_DOI_PREFIX = '10.48550/arxiv.';
const ARXIV_RECORD_HOSTS = new Set(['arxiv.org', 'www.arxiv.org', 'export.arxiv.org']);

// arXiv's documented identifier scheme:
// https://info.arxiv.org/help/arxiv_identifier.html
function arxivWorkId(identifier, allowRevision = false) {
  if (identifier.length > 100) return '';
  const workId = allowRevision ? identifier.replace(/v[1-9]\d*$/, '') : identifier;
  const modern = /^(\d{2})(0[1-9]|1[0-2])\.(\d{4,5})$/.exec(workId);
  if (modern) {
    const [, year, month, sequence] = modern;
    const date = Number(year + month);
    return date >= 704 && sequence.length === (date < 1501 ? 4 : 5) && Number(sequence) > 0 ? workId : '';
  }
  const legacy = /^[a-z]+(?:-[a-z]+)?(?:\.[a-z]{2})?\/(\d{2})(0[1-9]|1[0-2])(\d{3})$/i.exec(workId);
  if (!legacy) return '';
  const [, year, month, sequence] = legacy;
  const date = Number(year + month);
  return (date >= 9107 || date <= 703) && Number(sequence) > 0 ? workId.toLowerCase() : '';
}

function arxivIdFromRecordUrl(value) {
  if (typeof value !== 'string' || value.length > 256) return '';
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || !ARXIV_RECORD_HOSTS.has(url.hostname)
      || url.username || url.password || url.port) return '';
    const match = /^\/(abs|pdf|html)\/(.+)$/.exec(url.pathname);
    if (!match) return '';
    const [, section, identifier] = match;
    return arxivWorkId(section === 'pdf' ? identifier.replace(/\.pdf$/, '') : identifier, true);
  } catch {
    return '';
  }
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
  if (doi) {
    // Match only the unversioned arXiv DOI form. Keep explicit publisher and
    // version-specific DOI suffixes opaque, even when an arXiv URL is present.
    const arxivId = doi.startsWith(ARXIV_DOI_PREFIX) ? arxivWorkId(doi.slice(ARXIV_DOI_PREFIX.length)) : '';
    return { key: arxivId ? `arxiv:${arxivId}` : `doi:${doi}`, basis: 'doi', doi };
  }
  const arxivId = arxivIdFromRecordUrl(paper.url);
  if (arxivId) return { key: `arxiv:${arxivId}`, basis: 'provider_record_id' };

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
function publicationEvidence(paper, provenance) {
  const year = Number(paper.year);
  const validYear = Number.isInteger(year) && year >= 1500 && year <= new Date().getFullYear() ? year : null;
  const raw = typeof paper.publication_date === 'string' ? paper.publication_date : '';
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(raw + 'T00:00:00Z') : null;
  const date = parsed && Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === raw ? raw : '';
  return validYear || date ? [{ provider: provenance[0]?.provider || '', record_url: provenance[0]?.record_url || '', year: validYear, publication_date: date }] : [];
}

export function mergeScholarlyRecords(records) {
  const unique = new Map();
  for (const paper of records) {
    const identity = identityFor(paper);
    const { key, basis, doi } = identity;
    const provenance = sourceRecord(paper);
    const evidence = publicationEvidence(paper, provenance);
    const existing = unique.get(key);
    if (!existing) {
      unique.set(key, { ...paper,
        ...(paper.is_retracted === true || String(paper.publication_status || '').toLowerCase() === 'retracted'
          ? { is_retracted: true, publication_status: 'retracted' } : {}),
        _dedupeKey: key, identity_basis: basis,
        ...(identity.warning ? { identity_warning: true } : {}),
        indexed_by: provenance.map(source => source.provider), source_records: provenance,
        publication_metadata_sources: evidence,
        summary_source: hasSummary(paper.summary) ? (provenance[0]?.provider || '') : '' });
      continue;
    }
    for (const source of provenance) {
      if (!existing.source_records.some(item => item.provider === source.provider && item.record_url === source.record_url)) existing.source_records.push(source);
      if (!existing.indexed_by.includes(source.provider)) existing.indexed_by.push(source.provider);
    }
    for (const item of evidence) {
      if (!existing.publication_metadata_sources.some(other => JSON.stringify(other) === JSON.stringify(item))) existing.publication_metadata_sources.push(item);
    }
    const years = new Set(existing.publication_metadata_sources.map(item => item.year).filter(Boolean));
    const dates = new Set(existing.publication_metadata_sources.map(item => item.publication_date).filter(Boolean));
    if (years.size > 1) existing.year_conflict = true;
    if (dates.size > 1) existing.publication_date_conflict = true;
    // A provider's explicit retraction flag must not be lost during deduplication.
    if (paper.is_retracted === true || String(paper.publication_status || '').toLowerCase() === 'retracted') {
      existing.is_retracted = true;
      existing.publication_status = 'retracted';
    }
    const sameTitle = textKey(existing.title) === textKey(paper.title);
    if (!sameTitle) existing.metadata_conflict = true;
    // Only fill a missing abstract for matching DOI AND title. Never splice
    // abstracts, overwrite conflicting text, or enrich a title-only identity.
    if (doi && sameTitle && !hasSummary(existing.summary) && hasSummary(paper.summary)
      && doi === (scholarlyDoi(existing.doi) || scholarlyDoi(existing.url))) {
      existing.summary = paper.summary;
      existing.summary_source = provenance[0]?.provider || '';
    }
  }
  return [...unique.values()];
}

/**
 * Flag possible preprint/publication relationships within a result set.
 * Matching titles are not proof of version identity. Never merge citations,
 * abstracts or identifiers on this basis, and do not change ranking.
 */
export function markPossiblePublicationVersions(records) {
  const groups = new Map();
  const candidates = new Set();
  for (const [index, record] of records.entries()) {
    const title = textKey(record.title);
    if (title.split(' ').length < 5 || title.length < 25 || record.metadata_conflict) continue;
    const doi = scholarlyDoi(record.doi) || scholarlyDoi(record.url);
    const preprint = Boolean(doi.startsWith(ARXIV_DOI_PREFIX)
      ? arxivWorkId(doi.slice(ARXIV_DOI_PREFIX.length), true)
      : !doi && arxivIdFromRecordUrl(record.url));
    const publication = Boolean(doi && !doi.startsWith(ARXIV_DOI_PREFIX)
      && ['article', 'journal-article', 'conference-paper', 'proceedings-article'].includes(String(record.type || '').toLowerCase()));
    if (!preprint && !publication) continue;
    const authors = textKey(record.authors);
    const year = Number(record.year);
    if (!authors || !Number.isInteger(year) || year < 1500) continue;
    const key = title + '|' + authors;
    const group = groups.get(key) || [];
    for (const other of group) {
      if (other.preprint !== preprint && Math.abs(other.year - year) <= 3) {
        candidates.add(index);
        candidates.add(other.index);
      }
    }
    group.push({ index, preprint, year });
    groups.set(key, group);
  }
  return records.map((record, index) => {
    const rest = { ...record };
    delete rest.possible_publication_version;
    return candidates.has(index) ? { ...rest, possible_publication_version: true } : rest;
  });
}

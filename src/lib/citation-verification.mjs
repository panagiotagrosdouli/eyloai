import { describeCrossrefIntegrityNotice, crossrefIntegrityCaution, crossrefNoticeDate } from './citation-integrity-signals.mjs';

export function normalizeDoi(value) {
  if (typeof value !== 'string') return '';
  let doi = value.trim();
  doi = doi.replace(/^doi:\s*/i, '');
  doi = doi.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
  try {
    doi = decodeURIComponent(doi);
  } catch {
    return '';
  }
  return /^10\.\d{4,9}\/[^\s<>]{1,200}$/i.test(doi) ? doi.toLowerCase() : '';
}

function normalizeText(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function metadataText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function firstSurname(value, sourceSurname) {
  const firstAuthor = metadataText(value).split(',')[0] || '';
  const nameParts = normalizeText(firstAuthor).split(' ').filter(Boolean);
  // Compare the entire reported family name, including compound surnames.
  const surnameLength = sourceSurname.split(' ').filter(Boolean).length || 1;
  return nameParts.slice(-surnameLength).join(' ');
}

function metadataYear(value) {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d{4}$/.test(value.trim()))) return null;
  const year = Number(value);
  return Number.isInteger(year) && year >= 1000 && year <= 9999 ? year : null;
}

function crossrefYear(record) {
  for (const key of ['published', 'published-print', 'published-online']) {
    const parts = record?.[key]?.['date-parts'];
    if (!Array.isArray(parts) || !Array.isArray(parts[0])) continue;
    const year = metadataYear(parts[0][0]);
    if (year !== null) return year;
  }
  return null;
}

function crossrefUpdates(record, relation, includeIntegrity = false) {
  const updates = Array.isArray(record?.[relation]) ? record[relation] : [];
  return updates
    .filter(update => update && typeof update === 'object')
    .map(update => {
      const type = typeof update.type === 'string' ? update.type.trim().toLowerCase() : '';
      const label = metadataText(update.label);
      const doi = normalizeDoi(update.DOI);
      const noticeDate = crossrefNoticeDate(update.updated?.['date-parts']?.[0]);
      return {
        doi,
        type,
        label: label || type || 'Related update',
        source: metadataText(update.source),
        updated: noticeDate ? Number(noticeDate.slice(0, 4)) : null,
        isRetraction: type === 'retraction' || type === 'partial_retraction',
        ...(includeIntegrity ? { integrity: describeCrossrefIntegrityNotice(update, record.type) } : {}),
      };
    })
    .filter(update => update.doi || update.type || update.label !== 'Related update');
}

function field(label, status, savedValue, sourceValue, detail = '') {
  return { label, status, savedValue, sourceValue, detail };
}

export function compareCitationMetadata(saved, record) {
  const savedDoi = normalizeDoi(saved?.doi);
  const sourceDoi = normalizeDoi(record?.DOI);
  if (!savedDoi || !sourceDoi || savedDoi !== sourceDoi) {
    return {
      status: 'Unverified',
      note: 'Crossref did not return a record with the same DOI.',
      fields: [field('DOI', 'mismatch', metadataText(saved?.doi) || 'Not provided', metadataText(record?.DOI) || 'Not returned')],
    };
  }

  const fields = [field('DOI', 'match', saved?.doi, record.DOI)];
  const savedTitle = metadataText(saved?.title);
  const sourceTitle = Array.isArray(record?.title) ? metadataText(record.title[0]) : '';
  const savedTitleKey = normalizeText(savedTitle);
  const sourceTitleKey = normalizeText(sourceTitle);
  if (savedTitleKey && sourceTitleKey) {
    fields.push(field('Title', savedTitleKey === sourceTitleKey ? 'match' : 'mismatch', savedTitle, sourceTitle));
  } else {
    fields.push(field('Title', 'unavailable', savedTitle || 'Not saved', sourceTitle || 'Not returned'));
  }

  const savedYear = metadataYear(saved?.year);
  const sourceYear = crossrefYear(record);
  if (savedYear && sourceYear) {
    fields.push(field('Publication year', savedYear === sourceYear ? 'match' : 'mismatch', savedYear, sourceYear));
  } else {
    fields.push(field('Publication year', 'unavailable', savedYear || 'Not saved', sourceYear || 'Not returned'));
  }

  const sourceSurname = Array.isArray(record?.author) ? normalizeText(metadataText(record.author[0]?.family)) : '';
  const savedSurname = firstSurname(saved?.authors, sourceSurname);
  if (savedSurname && sourceSurname) {
    fields.push(field('First author surname', savedSurname === sourceSurname ? 'match' : 'mismatch', savedSurname, sourceSurname));
  } else {
    fields.push(field('First author surname', 'unavailable', savedSurname || 'Not saved', sourceSurname || 'Not returned'));
  }

  const hasMismatch = fields.some(item => item.status === 'mismatch');
  const hasUnavailable = fields.some(item => item.status === 'unavailable');
  // Crossref's updated-by points to notices about this DOI. The inverse,
  // update-to, means this DOI is itself a notice about another work.
  const updateNotices = crossrefUpdates(record, 'updated-by');
  const updatedWorks = crossrefUpdates(record, 'update-to');
  const integrityNotices = crossrefUpdates(record, 'updated-by', true).map(({ integrity, doi, source }) => ({ ...integrity, doi, source: source || 'Crossref (underlying source not supplied)' }));
  const integrityCaution = crossrefIntegrityCaution(integrityNotices);
  const hasRetraction = updateNotices.some(update => update.type === 'retraction');
  const hasPartialRetraction = updateNotices.some(update => update.type === 'partial_retraction');
  let retractionStatus = 'No Crossref update notice listed';
  if (hasRetraction) retractionStatus = 'Retraction notice found for this work';
  else if (hasPartialRetraction) retractionStatus = 'Partial retraction notice found for this work';
  else if (integrityCaution === 'withdrawn_or_removed') retractionStatus = 'Withdrawal or removal notice found for this work';
  else if (integrityCaution === 'expression_of_concern') retractionStatus = 'Expression of concern found for this work';
  else if (updateNotices.length) retractionStatus = 'Other update notice listed';
  else if (updatedWorks.length) retractionStatus = 'This DOI is an update notice for another work';
  const caveat = 'Crossref metadata comparison only; matching metadata does not establish scientific correctness.';
  const interpretation = hasRetraction
    ? 'Do not use retracted findings as supporting evidence.'
    : hasPartialRetraction
      ? 'Check the notice before relying on findings that may be affected.'
      : integrityCaution === 'withdrawn_or_removed'
        ? 'Check the withdrawal or removal notice before using this work as evidence.'
        : integrityCaution === 'expression_of_concern'
          ? 'Review the expression of concern before relying on the findings.'
          : 'Crossref update notices are useful signals, but an absent notice does not confirm that no correction or retraction exists.';
  return {
    status: hasMismatch || hasUnavailable ? 'Partially verified' : 'Verified',
    note: caveat + ' ' + interpretation,
    fields,
    source: 'Crossref',
    sourceUrl: 'https://api.crossref.org/works/' + encodeURIComponent(sourceDoi),
    journal: Array.isArray(record?.['container-title']) ? metadataText(record['container-title'][0]) : '',
    updateNotices,
    updatedWorks,
    integrityNotices,
    retractionStatus,
    evidenceCaution: integrityCaution === 'not_assessed' && updatedWorks.length ? 'review_updates' : integrityCaution,
  };
}

export async function verifyCitation(saved, fetchImpl = fetch) {
  const doi = normalizeDoi(saved?.doi);
  if (!doi) return { status: 'Unverified', note: 'A valid DOI is not available in this saved record.', fields: [] };

  const params = new URLSearchParams({ provider: 'crossref', doi });
  const response = await fetchImpl('/api/discovery?' + params.toString(), {
    headers: { accept: 'application/json' },
  });
  if (response.status === 404) {
    return { status: 'Unverified', note: 'Crossref did not return a record for this DOI.', fields: [] };
  }
  if (!response.ok) throw new Error(response.status === 429
    ? 'Crossref rate limited the check. Please retry later.'
    : 'Crossref verification failed (' + response.status + ').');

  const data = await response.json();
  if (!data?.message || typeof data.message !== 'object' || Array.isArray(data.message)) {
    throw new Error('Crossref returned an unreadable metadata response.');
  }
  return compareCitationMetadata(saved, data.message);
}

// Metadata agreement is independent of scientific reliability.
export function citationVerificationPresentation(result) {
  if (!result) return null;
  if (result.evidenceCaution === 'retracted') return { label: 'Retracted work — do not rely on findings', tone: 'danger' };
  if (result.evidenceCaution === 'partially_retracted') return { label: 'Partial retraction — review affected findings', tone: 'warning' };
  if (result.evidenceCaution === 'withdrawn_or_removed') return { label: 'Withdrawal or removal notice — review before relying on findings', tone: 'warning' };
  if (result.evidenceCaution === 'expression_of_concern') return { label: 'Expression of concern — review before relying on findings', tone: 'warning' };
  if (result.evidenceCaution === 'review_updates') return { label: 'Update notice — review before relying on findings', tone: 'warning' };
  return { label: result.status === 'Verified' ? 'Metadata match only' : result.status === 'Partially verified' ? 'Partial metadata match' : 'Metadata unverified', tone: result.status === 'Verified' ? 'neutral' : 'warning' };
}

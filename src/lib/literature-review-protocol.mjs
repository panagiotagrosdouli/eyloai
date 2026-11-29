// Human-authored protocol, not an AI-generated claim of PRISMA compliance.
// Persisted as a user-owned Project JSONB field through existing Supabase RLS.
export const REVIEW_PROTOCOL_VERSION = 1;
export const REVIEW_TYPES = Object.freeze(['scoping', 'systematic', 'narrative']);
export const SCREENING_DECISIONS = Object.freeze(['undecided', 'include', 'exclude']);

function clean(value, limit = 6000) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

export function emptyReviewProtocol() {
  return {
    version: REVIEW_PROTOCOL_VERSION,
    question: '',
    review_type: 'scoping',
    search_databases: '',
    search_strings: '',
    search_date: '',
    inclusion_criteria: '',
    exclusion_criteria: '',
    methods_notes: '',
    screening: [],
  };
}

/**
 * @param {Record<string, any>} input
 * @param {string[]} authorizedPaperIds IDs actually returned by the user's
 *   authenticated SavedPaper repository. Never accept arbitrary paper IDs.
 */
export function validateReviewProtocol(input = {}, authorizedPaperIds = []) {
  const errors = [];
  const validIds = new Set(authorizedPaperIds.map(String));
  const result = {
    version: REVIEW_PROTOCOL_VERSION,
    question: clean(input.question, 500),
    review_type: REVIEW_TYPES.includes(input.review_type) ? input.review_type : 'scoping',
    search_databases: clean(input.search_databases, 1000),
    search_strings: clean(input.search_strings, 6000),
    search_date: clean(input.search_date, 20),
    inclusion_criteria: clean(input.inclusion_criteria, 4000),
    exclusion_criteria: clean(input.exclusion_criteria, 4000),
    methods_notes: clean(input.methods_notes, 4000),
    screening: [],
  };
  if (!result.question) errors.push('Enter a research question.');
  if (!result.search_strings) errors.push('Record at least one reproducible search string.');
  if (!result.search_databases) errors.push('Record the databases or sources actually searched.');
  if (!result.inclusion_criteria || !result.exclusion_criteria) {
    errors.push('Record both inclusion and exclusion criteria.');
  }
  if (result.search_date && !/^\d{4}-\d{2}-\d{2}$/.test(result.search_date)) {
    errors.push('Use YYYY-MM-DD for the search date.');
  }
  if (result.search_date && /^\d{4}-\d{2}-\d{2}$/.test(result.search_date)) {
    const parsed = new Date(result.search_date + 'T00:00:00Z');
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== result.search_date) {
      errors.push('The search date is not a valid calendar date.');
    }
  }

  const seen = new Set();
  const records = Array.isArray(input.screening) ? input.screening : [];
  if (records.length > 100) errors.push('Screen a maximum of 100 saved papers per protocol.');
  for (const item of records.slice(0, 100)) {
    const paperId = clean(item?.paper_id, 150);
    if (!paperId || !validIds.has(paperId)) {
      errors.push('One screening record is not in your authorized saved Library.');
      continue;
    }
    if (seen.has(paperId)) {
      errors.push('A publication has duplicate screening decisions.');
      continue;
    }
    seen.add(paperId);
    const decision = SCREENING_DECISIONS.includes(item?.decision) ? item.decision : 'undecided';
    const reason = clean(item?.reason, 500);
    if (decision === 'exclude' && !reason) errors.push('Record a reason for each excluded study.');
    result.screening.push({ paper_id: paperId, decision, reason });
  }

  return { ok: errors.length === 0, errors, protocol: result };
}

export function screeningCounts(protocol) {
  const records = Array.isArray(protocol?.screening) ? protocol.screening : [];
  return {
    considered: records.length,
    included: records.filter(item => item.decision === 'include').length,
    excluded: records.filter(item => item.decision === 'exclude').length,
    undecided: records.filter(item => item.decision === 'undecided').length,
  };
}

function normalizedDoi(paper) {
  const raw = String(paper?.doi || paper?.url || '').trim();
  const doi = raw.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '').trim().toLowerCase();
  return /^10\.\d{4,9}\/.+/.test(doi) ? doi : '';
}

function normalizedTitle(paper) {
  return String(paper?.title || '').normalize('NFKC').toLocaleLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, ' ').replace(/\s+/g, ' ').trim();
}

/** Identify exact bibliographic duplicate candidates without merging or excluding records. */
export function findLiteratureDuplicateCandidates(input) {
  if (!Array.isArray(input) || input.length > 500) throw new Error('Duplicate review supports at most 500 saved publications.');
  const byDoi = new Map();
  const byTitle = new Map();
  for (const paper of input) {
    const id = String(paper?.id || '').trim();
    if (!id || id.length > 150) continue;
    const doi = normalizedDoi(paper);
    const title = normalizedTitle(paper);
    const index = doi ? byDoi : byTitle;
    const key = doi || title;
    if (!key) continue;
    if (!index.has(key)) index.set(key, new Map());
    index.get(key).set(id, { id, title: String(paper.title || '').slice(0, 500), doi: doi || '', year: paper.year || null, url: isSafeLiteratureSourceUrl(paper.url) ? paper.url : '' });
  }
  const groups = [];
  const groupsToReview = [{ method: 'doi', index: byDoi }, { method: 'title_without_doi', index: byTitle }];
  for (const { method, index } of groupsToReview) {
    for (const [key, records] of index) {
      if (records.size < 2) continue;
      groups.push({ method, key, papers: [...records.values()].sort((a, b) => a.id.localeCompare(b.id)) });
    }
  }
  return groups.sort((a, b) => a.method.localeCompare(b.method) || a.key.localeCompare(b.key)).slice(0, 100);
}

/** Export only human-reviewed records and known saved publication metadata. */
export function reviewProtocolSnapshot(project, protocol, savedPapers, exportedAt) {
  const indexed = new Map(savedPapers.map(paper => [String(paper.id), paper]));
  const screening = (protocol.screening || []).flatMap(record => {
    const paper = indexed.get(String(record.paper_id));
    if (!paper) return [];
    return [{
      paper_id: record.paper_id,
      title: paper.title || '',
      doi: paper.doi || '',
      url: paper.url || '',
      year: paper.year || null,
      decision: record.decision,
      reason: record.reason,
    }];
  });
  return {
    format: 'eylo-literature-review-protocol',
    version: REVIEW_PROTOCOL_VERSION,
    exported_at: exportedAt,
    project_id: project.id,
    project_title: project.title || '',
    protocol: { ...protocol, screening },
    counts: screeningCounts({ screening }),
    reporting_note: 'Researcher-authored protocol and screening log. Not a PRISMA-compliant systematic review or evidence-synthesis certification.',
  };
}

/** Do not make untrusted saved-paper URLs into executable browser links. */
export function isSafeLiteratureSourceUrl(input) {
  try {
    const url = new URL(String(input || ''));
    return (url.protocol === 'https:' || url.protocol === 'http:')
      && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

/**
 * Detect unsaved edits even if the protocol currently fails validation.
 * Ignore server timestamps and the order in which screening entries appear.
 */
export function reviewProtocolDraftKey(input = {}) {
  const defaults = emptyReviewProtocol();
  const keys = [
    'question', 'review_type', 'search_databases', 'search_strings', 'search_date',
    'inclusion_criteria', 'exclusion_criteria', 'methods_notes',
  ];
  return JSON.stringify({
    ...Object.fromEntries(keys.map(key => [key, input?.[key] ?? defaults[key]])),
    screening: (Array.isArray(input?.screening) ? input.screening : [])
      .map(item => ({
        paper_id: String(item?.paper_id ?? ''),
        decision: item?.decision ?? 'undecided',
        reason: item?.reason ?? '',
      }))
      .sort((a, b) => a.paper_id.localeCompare(b.paper_id)),
  });
}

export function hasUnsavedReviewChanges(current, saved) {
  return reviewProtocolDraftKey(current) !== reviewProtocolDraftKey(saved);
}

/**
 * Portable human-reviewed screening log. Never infer full-text eligibility
 * or study findings from records; only exported decisions are researcher authored.
 * Prefix spreadsheet formulas so a CSV opened in Excel/Sheets cannot execute them.
 */
export function screeningLogCsv(snapshot) {
  const fields = ['paper_id', 'title', 'doi', 'url', 'year', 'decision', 'reason'];
  const escapeCell = value => {
    let content = String(value ?? '');
    if (/^[\s\uFEFF]*[=+@\t\r-]/u.test(content)) content = "'" + content;
    return '"' + content.replaceAll('"', '""') + '"';
  };
  const rows = Array.isArray(snapshot?.protocol?.screening) ? snapshot.protocol.screening : [];
  return [fields.join(','), ...rows.map(row => fields.map(key => escapeCell(row?.[key])).join(','))].join('\r\n') + '\r\n';
}

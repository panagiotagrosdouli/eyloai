import { validateReviewExtraction, extractionDraftKey } from './literature-review-extraction.mjs';

// Human-authored protocol, not an AI-generated claim of PRISMA compliance.
// Persisted as a user-owned Project JSONB field through existing Supabase RLS.
export const REVIEW_PROTOCOL_VERSION = 1;
export const REVIEW_TYPES = Object.freeze(['scoping', 'systematic', 'narrative']);
export const SCREENING_DECISIONS = Object.freeze(['undecided', 'include', 'exclude']);
export const FULL_TEXT_DECISIONS = Object.freeze(['not_assessed', 'include', 'exclude', 'not_retrieved']);
export const REVIEW_SCREENING_LIMIT = 100;
export const REVIEW_FIELD_LIMITS = Object.freeze({ question: 500, search_databases: 1000, search_strings: 6000, search_date: 20, inclusion_criteria: 4000, exclusion_criteria: 4000, methods_notes: 4000 });

function clean(value, limit = 6000) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

// Saved-paper identifiers must be exact strings from the authorized Library.
function validReviewPaperId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 150 && value === value.trim();
}

// Store the researcher's own tool-specific terminology; do not map unlike
// appraisal instruments to a shared risk score or infer an overall judgment.
export const BIAS_APPRAISAL_FIELDS = Object.freeze({ instrument: 200, scope: 500, judgment: 200, rationale: 2000 });

export function validateBiasAppraisal(input) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: ['Invalid risk-of-bias appraisal.'], value: null };
  if (Object.keys(input).some(key => !Object.hasOwn(BIAS_APPRAISAL_FIELDS, key))) errors.push('Unknown appraisal field.');
  const value = Object.fromEntries(Object.entries(BIAS_APPRAISAL_FIELDS).map(([field, limit]) => {
    if (typeof input[field] !== 'string' || !input[field].trim() || input[field].length > limit) errors.push('Record a valid appraisal ' + field + '.');
    return [field, clean(input[field], limit)];
  }));
  return { ok: errors.length === 0, errors, value };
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
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: ['Invalid protocol format.'], protocol: emptyReviewProtocol() };
  if (input.version !== undefined && input.version !== REVIEW_PROTOCOL_VERSION) errors.push('Unsupported protocol version.');
  if (input.review_type !== undefined && !REVIEW_TYPES.includes(input.review_type)) errors.push('Invalid review type.');
  if (input.screening !== undefined && !Array.isArray(input.screening)) errors.push('Invalid screening log.');
  for (const [field, limit] of Object.entries(REVIEW_FIELD_LIMITS)) {
    if (input[field] !== undefined && (typeof input[field] !== 'string' || input[field].length > limit)) errors.push('Invalid or oversized ' + field + '.');
  }
  if (!Array.isArray(authorizedPaperIds) || !Array.from(authorizedPaperIds).every(validReviewPaperId)) errors.push('Invalid authorized saved Library identifiers.');
  const validIds = new Set((Array.isArray(authorizedPaperIds) ? authorizedPaperIds : []).filter(validReviewPaperId));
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
  if (records.length > REVIEW_SCREENING_LIMIT) errors.push(`Screen a maximum of ${REVIEW_SCREENING_LIMIT} saved papers per protocol.`);
  for (const item of records.slice(0, REVIEW_SCREENING_LIMIT)) {
    if (!item || typeof item !== 'object' || Array.isArray(item) || !validReviewPaperId(item.paper_id)) { errors.push('Invalid screening record identifier.'); continue; }
    const paperId = item.paper_id;
    if (!paperId || !validIds.has(paperId)) {
      errors.push('One screening record is not in your authorized saved Library.');
      continue;
    }
    if (seen.has(paperId)) {
      errors.push('A publication has duplicate screening decisions.');
      continue;
    }
    seen.add(paperId);
    if (!SCREENING_DECISIONS.includes(item.decision)) { errors.push('Invalid screening decision.'); continue; }
    const decision = item.decision;
    if (item.reason !== undefined && (typeof item.reason !== 'string' || item.reason.length > 500)) errors.push('Invalid or oversized screening reason.');
    const reason = clean(item?.reason, 500);
    if (decision === 'exclude' && !reason) errors.push('Record a reason for each excluded study.');
    const fullTextDecision = item.full_text_decision === undefined ? 'not_assessed' : item.full_text_decision;
    const fullTextReason = clean(item.full_text_reason, 500);
    if (!FULL_TEXT_DECISIONS.includes(fullTextDecision)) errors.push('Invalid full-text decision.');
    if (item.full_text_reason !== undefined && (typeof item.full_text_reason !== 'string' || item.full_text_reason.length > 500)) errors.push('Invalid or oversized full-text reason.');
    if (fullTextDecision !== 'not_assessed') {
      if (decision !== 'include') errors.push('Full-text assessment requires title and abstract inclusion.');
      if (!fullTextReason) errors.push('Record a reason or source location for each full-text decision.');
    } else if (fullTextReason) errors.push('Choose a full-text decision for the recorded reason.');
    const appraisal = item.bias_appraisal == null ? null : validateBiasAppraisal(item.bias_appraisal);
    if (appraisal) {
      if (decision !== 'include' || fullTextDecision !== 'include' || !fullTextReason) errors.push('Risk-of-bias appraisal requires recorded full-text inclusion.');
      errors.push(...appraisal.errors);
    }
    const extraction = item.data_extraction == null ? null : validateReviewExtraction(item.data_extraction);
    if (extraction) {
      if (decision !== 'include' || fullTextDecision !== 'include' || !fullTextReason) errors.push('Data extraction requires recorded full-text inclusion.');
      errors.push(...extraction.errors);
    }
    result.screening.push({ paper_id: paperId, decision, reason,
      ...(fullTextDecision !== 'not_assessed' ? { full_text_decision: fullTextDecision, full_text_reason: fullTextReason } : {}),
      ...(appraisal?.ok ? { bias_appraisal: appraisal.value } : {}),
      ...(extraction?.ok ? { data_extraction: extraction.value } : {}),
    });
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

/** Separate record-level counts; no inference of unique studies or PRISMA flow. */
export function fullTextScreeningCounts(protocol) {
  const records = (Array.isArray(protocol?.screening) ? protocol.screening : []).filter(row => row?.decision === 'include');
  const counts = { eligible: records.length, included: 0, excluded: 0, not_retrieved: 0, not_assessed: 0 };
  for (const row of records) {
    const status = row.full_text_decision;
    const reasonValid = typeof row.full_text_reason === 'string' && row.full_text_reason.length <= 500 && row.full_text_reason.trim();
    if (reasonValid && status === 'include') counts.included++;
    else if (reasonValid && status === 'exclude') counts.excluded++;
    else if (reasonValid && status === 'not_retrieved') counts.not_retrieved++;
    else counts.not_assessed++;
  }
  return counts;
}

/** Export only human-reviewed records and known saved publication metadata. */
export function reviewProtocolSnapshot(project, protocol, savedPapers, exportedAt) {
  const indexed = new Map((Array.isArray(savedPapers) ? savedPapers : [])
    .filter(paper => paper && typeof paper === 'object' && !Array.isArray(paper) && validReviewPaperId(paper.id))
    .map(paper => [paper.id, paper]));
  const screening = (Array.isArray(protocol?.screening) ? protocol.screening : []).flatMap(record => {
    if (!record || typeof record !== 'object' || Array.isArray(record) || !validReviewPaperId(record.paper_id)) return [];
    const paper = indexed.get(record.paper_id);
    if (!paper) return [];
    return [{
      paper_id: record.paper_id,
      title: paper.title || '',
      doi: paper.doi || '',
      url: isSafeLiteratureSourceUrl(paper.url) ? paper.url : '',
      year: paper.year || null,
      decision: record.decision,
      reason: record.reason,
      ...(record.full_text_decision && record.full_text_decision !== 'not_assessed' ? { full_text_decision: record.full_text_decision, full_text_reason: record.full_text_reason } : {}),
      ...(record.decision === 'include' && record.full_text_decision === 'include' && typeof record.full_text_reason === 'string' && record.full_text_reason.trim() && validateBiasAppraisal(record.bias_appraisal).ok ? { bias_appraisal: validateBiasAppraisal(record.bias_appraisal).value } : {}),
      ...(record.decision === 'include' && record.full_text_decision === 'include' && typeof record.full_text_reason === 'string' && record.full_text_reason.trim() && validateReviewExtraction(record.data_extraction).ok ? { data_extraction: validateReviewExtraction(record.data_extraction).value } : {}),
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
    full_text_counts: fullTextScreeningCounts({ screening }),
    reporting_note: 'Researcher-authored protocol and screening log. Not a PRISMA-compliant systematic review or evidence-synthesis certification.',
  };
}

/** Do not make untrusted saved-paper URLs into executable browser links. */
export function isSafeLiteratureSourceUrl(input) {
  if (typeof input !== 'string' || !/^https?:\/\/[^/?#]/i.test(input)
    || /[\s\\]/u.test(input) || Array.from(input).some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) return false;
  try {
    const url = new URL(input);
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
        full_text_decision: item?.full_text_decision ?? 'not_assessed',
        full_text_reason: item?.full_text_reason ?? '',
        bias_appraisal: item?.bias_appraisal == null ? null : Object.fromEntries(Object.keys(BIAS_APPRAISAL_FIELDS).map(key => [key, item.bias_appraisal?.[key] ?? ''])),
        data_extraction: extractionDraftKey(item?.data_extraction),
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
  if (rows.some(row => row?.full_text_decision && row.full_text_decision !== 'not_assessed')) fields.push('full_text_decision', 'full_text_reason');
  const appraisalFields = Object.keys(BIAS_APPRAISAL_FIELDS).map(key => 'bias_' + key);
  if (rows.some(row => row?.bias_appraisal)) fields.push(...appraisalFields);
  if (rows.some(row => row?.data_extraction)) fields.push('data_extraction_json');
  return [fields.join(','), ...rows.map(row => fields.map(key => escapeCell(key === 'data_extraction_json' ? (row?.data_extraction ? JSON.stringify(row.data_extraction) : '') : appraisalFields.includes(key) ? row?.bias_appraisal?.[key.slice(5)] : row?.[key])).join(','))].join('\r\n') + '\r\n';
}

/** Confirm the saved protocol, including the exact submitted revision timestamp. */
export function verifyReviewProtocolSave(saved, projectId, intended, authorizedPaperIds) {
  const actual = validateReviewProtocol(saved?.review_protocol, authorizedPaperIds);
  if (!projectId || saved?.id !== projectId || !Number.isFinite(Date.parse(saved.updated_date))
      || !actual.ok || saved.review_protocol.version !== REVIEW_PROTOCOL_VERSION
      || !intended.updated_at || saved.review_protocol.updated_at !== intended.updated_at
      || reviewProtocolDraftKey(actual.protocol) !== reviewProtocolDraftKey(intended)) {
    throw new Error('Saved protocol could not be verified.');
  }
}

/**
 * Researcher-authored reporting checklist, not a reproducibility determination.
 * No manuscript is uploaded or sent to an AI model by this feature.
 */
export const REPRODUCIBILITY_ITEMS = Object.freeze([
  ['research_question', 'Research question and hypotheses', 'Record prespecified hypotheses, objectives and deviations.'],
  ['study_design', 'Study design and sampling', 'Describe design, sample-size rationale and recruitment.'],
  ['variables', 'Variables and measures', 'Define outcomes, exposures, instruments and operational definitions.'],
  ['procedure', 'Procedures and experimental conditions', 'Record protocol steps, settings and laboratory conditions.'],
  ['analysis', 'Statistical methods and analysis plan', 'Specify transformations, tests, models and assumptions.'],
  ['data_availability', 'Data availability and access conditions', 'Record repository DOI, data dictionary or access restrictions.'],
  ['code_availability', 'Code and computational environment', 'Record versioned code, package versions, seeds and environment.'],
  ['ethics', 'Ethics, consent and disclosure', 'Describe ethics review, consent and relevant conflicts/disclosures.'],
]);
export const REPRODUCIBILITY_STATUSES = Object.freeze(['not_assessed', 'documented', 'missing', 'not_applicable']);
const validIds = new Set(REPRODUCIBILITY_ITEMS.map(item => item[0]));
const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';

// The live inventory and saved checklist must read the same own entries.
function checklistEntries(review) {
  const raw = review?.entries;
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
}

function ownChecklistEntry(raw, id) {
  return Object.hasOwn(raw, id) ? raw[id] : undefined;
}

export function emptyReproducibilityReview() {
  return { version: 1, manuscript_reference: '', scope_notes: '', entries: {}, updated_at: '' };
}

export function validateReproducibilityReview(input = {}) {
  const errors = [];
  const entries = {};
  if (!input || typeof input !== 'object' || Array.isArray(input) || ('version' in input && input.version !== undefined && input.version !== 1)) errors.push('Unsupported checklist format.');
  if (input?.entries !== undefined && (!input.entries || typeof input.entries !== 'object' || Array.isArray(input.entries))) errors.push('Invalid checklist entries.');
  for (const [field, max] of /** @type {const} */ ([['manuscript_reference', 400], ['scope_notes', 2000], ['updated_at', 40]])) {
    if (input?.[field] !== undefined && (typeof input[field] !== 'string' || input[field].length > max)) errors.push('Invalid or oversized ' + field + '.');
  }
  if (input?.updated_at && !Number.isFinite(Date.parse(input.updated_at))) errors.push('Invalid checklist timestamp.');
  const raw = checklistEntries(input);
  if (Object.keys(raw).some(key => !validIds.has(key))) errors.push('Unknown assessment item.');
  for (const [id] of REPRODUCIBILITY_ITEMS) {
    const source = Object.hasOwn(raw, id) ? ownChecklistEntry(raw, id) : {};
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      errors.push('Invalid entry for ' + id + '.');
      continue;
    }
    const status = source.status === undefined ? 'not_assessed' : source.status;
    if (source.evidence !== undefined && (typeof source.evidence !== 'string' || source.evidence.length > 1200)) errors.push('Invalid or oversized evidence for ' + id + '.');
    if (!REPRODUCIBILITY_STATUSES.includes(status)) {
      errors.push(`Invalid status for ${id}.`);
      continue;
    }
    const evidence = clean(source.evidence, 1200);
    if (status === 'documented' && !evidence) {
      errors.push(`Provide a source location or explanation for ${id}.`);
    }
    if (status === 'not_applicable' && !evidence) {
      errors.push(`Explain why ${id} is not applicable.`);
    }
    entries[id] = { status, evidence };
  }
  const manuscript_reference = clean(input?.manuscript_reference, 400);
  const scope_notes = clean(input?.scope_notes, 2000);
  if (!manuscript_reference) errors.push('Record the manuscript, protocol, dataset or project materials assessed.');
  return {
    ok: errors.length === 0,
    errors,
    value: {
      version: 1, manuscript_reference, scope_notes, entries,
      updated_at: clean(input?.updated_at, 40),
    },
  };
}

// Use the same evidence requirements for live draft totals and follow-ups as
// for saving. A checked box alone is not a documented source location.
function reproducibilityEntryState(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry) || !REPRODUCIBILITY_STATUSES.includes(entry.status)) {
    return { status: 'not_assessed', reason: 'not_assessed' };
  }
  const evidenceValid = entry.evidence === undefined || (typeof entry.evidence === 'string' && entry.evidence.length <= 1200);
  if (entry.status === 'documented' || entry.status === 'not_applicable') {
    return evidenceValid && typeof entry.evidence === 'string' && entry.evidence.trim()
      ? { status: entry.status, reason: null }
      : { status: 'not_assessed', reason: 'explanation_required' };
  }
  if (!evidenceValid) return { status: 'not_assessed', reason: 'not_assessed' };
  return { status: entry.status, reason: entry.status };
}

export function reproducibilityDocumentationSummary(review) {
  const raw = checklistEntries(review);
  const counts = Object.fromEntries(REPRODUCIBILITY_STATUSES.map(status => [status, 0]));
  for (const [id] of REPRODUCIBILITY_ITEMS) {
    const { status } = reproducibilityEntryState(ownChecklistEntry(raw, id));
    counts[status] += 1;
  }
  return {
    counts,
    total: REPRODUCIBILITY_ITEMS.length,
    disclaimer: 'Human-authored reporting inventory. Documented information is not proof that methods or results can be reproduced.',
  };
}

export function reproducibilityReviewSnapshot(project, review, exportedAt) {
  const result = validateReproducibilityReview(review);
  if (!result.ok) throw new Error(result.errors.join(' '));
  return {
    format: 'eylo-reproducibility-documentation', version: 1,
    project_id: String(project?.id || ''), project_title: clean(project?.title, 400),
    exported_at: exportedAt, review: result.value,
    summary: reproducibilityDocumentationSummary(result.value),
    limitation: 'Self-reported source locations have not been independently validated; no rerun or reproducibility verification was performed.',
  };
}

/** The receipt must contain the actual submitted review, not merely a project ID. */
export function verifyReproducibilitySave(saved, projectId, intended, ownerId) {
  const review = saved?.reproducibility_review;
  const result = validateReproducibilityReview(review);
  const expected = validateReproducibilityReview(intended);
  if (!ownerId || saved?.user_id !== ownerId || saved?.id !== projectId || !projectId || typeof saved.updated_date !== 'string'
      || !Number.isFinite(Date.parse(saved.updated_date)) || review?.version !== 1
      || !result.ok || !expected.ok || !expected.value.updated_at
      || JSON.stringify(result.value) !== JSON.stringify(expected.value)) {
    throw new Error('Saved checklist could not be verified. Reload before retrying.');
  }
  return result.value;
}

/** Human-review action inventory derived from the existing checklist without new stored fields. */
export function reproducibilityFollowUps(review) {
  const raw = checklistEntries(review);
  return REPRODUCIBILITY_ITEMS.flatMap(([id, label, help]) => {
    const { reason } = reproducibilityEntryState(ownChecklistEntry(raw, id));
    return reason ? [{ id, label, action: help, reason }] : [];
  });
}

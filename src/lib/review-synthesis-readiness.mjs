import { validateReviewProtocol, fullTextScreeningCounts, screeningCounts } from './literature-review-protocol.mjs';

const TASKS = Object.freeze({
  review_unscreened_library: 'Review loaded library publications without a screening record; add only relevant candidates to this review.',
  screen_titles: 'Resolve remaining title and abstract decisions.',
  retrieve_full_text: 'Try to retrieve unavailable full texts and document access limitations.',
  assess_full_text: 'Complete outstanding full-text eligibility assessments.',
  record_appraisal: 'Complete researcher risk-of-bias appraisals for included publications.',
  extract_results: 'Complete source-located data extraction for included publications.',
  check_study_identity: 'Check whether publications represent overlapping or identical studies.',
  check_comparability: 'Review outcomes, timepoints, effect scales and clinical or methodological comparability.',
  review_synthesis_method: 'Select and document an appropriate synthesis method with researcher review.',
});

export function reviewSynthesisReadiness(protocol, papers) {
  const unavailable = reason => ({ available: /** @type {const} */ (false), reason });
  if (!Array.isArray(papers)) return unavailable('Publication records are unavailable.');
  const ids = new Set();
  for (const paper of papers) {
    if (!paper || typeof paper.id !== 'string' || !paper.id.trim() || ids.has(paper.id)) return unavailable('Resolve invalid or duplicate publication identities.');
    ids.add(paper.id);
  }
  if (!protocol || !Array.isArray(protocol.screening)) return unavailable('Save a valid review protocol first.');
  const checked = validateReviewProtocol(protocol, [...ids]);
  if (!checked.ok) return unavailable('Resolve incomplete protocol fields or invalid screening, appraisal and extraction records first.');
  const normalized = checked.protocol;
  const title = screeningCounts(normalized);
  // The loaded library can include unrelated publications and may be paginated.
  // This is a separate documentation count, never an eligibility decision.
  const loadedWithoutScreening = ids.size - title.considered;
  const full = fullTextScreeningCounts(normalized);
  const included = normalized.screening.filter(row => row.full_text_decision === 'include');
  const appraised = included.filter(row => row.bias_appraisal).length;
  const extracted = included.filter(row => row.data_extraction).length;
  const resultRecords = included.reduce((sum,row) => sum + (row.data_extraction?.results.length || 0), 0);
  const taskIds = [];
  if (loadedWithoutScreening) taskIds.push('review_unscreened_library');
  if (title.undecided) taskIds.push('screen_titles');
  if (full.not_retrieved) taskIds.push('retrieve_full_text');
  if (full.not_assessed) taskIds.push('assess_full_text');
  if (appraised < included.length) taskIds.push('record_appraisal');
  if (extracted < included.length) taskIds.push('extract_results');
  if (included.length) taskIds.push('check_study_identity', 'check_comparability', 'review_synthesis_method');
  return {
    available: /** @type {const} */ (true),
    counts: { recordedPublications:title.considered, loadedWithoutScreening, titlePending:title.undecided, fullTextPending:full.not_assessed, fullTextNotRetrieved:full.not_retrieved, fullTextIncluded:included.length, appraisedPublications:appraised, extractedPublications:extracted, resultRecords },
    tasks: taskIds.map(id=>({id,label:TASKS[id]})),
    limitation: 'Recorded publication rows only, not unique studies or search coverage. Loaded library records without screening may be unrelated or incomplete because of pagination; they are not automatically review candidates. Completed documentation does not establish eligibility, scientific validity, independence or readiness for pooling.',
  };
}

// Only numerical coverage and allowlisted task IDs leave this feature.
// No titles, identifiers, protocol notes, judgments or extracted results.
export function buildReadinessPrioritization(readiness) {
  if (!readiness?.available || !readiness.tasks.length) throw new Error('No review tasks to prioritize.');
  const ids = readiness.tasks.map(task => task.id);
  return {
    prompt: 'Prioritize the following researcher review tasks in a defensible order. Return each allowed task ID exactly once, with no prose. Counts are recorded publication-level documentation, not study counts. Do not infer readiness, validity, or results. Preserve every task.\n' + JSON.stringify({counts:readiness.counts, tasks:readiness.tasks}),
    response_json_schema: {type:'object',additionalProperties:false,required:['task_ids'],properties:{task_ids:{type:'array',items:{type:'string',enum:ids},minItems:ids.length,maxItems:ids.length}}},
  };
}
export function validateReadinessPriority(readiness, response) {
  const allowed = readiness?.available ? readiness.tasks : [];
  const order = response?.task_ids;
  if (!response || typeof response !== 'object' || Array.isArray(response) || Object.keys(response).length!==1 || !Array.isArray(order) || order.length !== allowed.length || new Set(order).size !== allowed.length || Array.from(order).some(id=>typeof id!=='string'||!allowed.some(task=>task.id===id))) throw new Error('EYRA returned an incomplete or invalid task order.');
  return order.map(id=>allowed.find(task=>task.id===id));
}

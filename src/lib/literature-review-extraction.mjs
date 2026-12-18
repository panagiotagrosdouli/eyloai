// Researcher-transcribed evidence, not automatically verified or synthesized.
export const EXTRACTION_RESULT_LIMIT = 10;
export const EXTRACTION_STUDY_FIELDS = Object.freeze({ study_design: 500, population: 1000 });
export const EXTRACTION_RESULT_FIELDS = Object.freeze({ outcome: 500, timepoint: 200, comparison: 500, reported_result: 2000, source_location: 500 });

function fields(input, definitions, label, errors) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    errors.push('Invalid ' + label + '.');
    return null;
  }
  if (Object.keys(input).some(key => !Object.hasOwn(definitions, key))) errors.push('Unknown ' + label + ' field.');
  return Object.fromEntries(Object.entries(definitions).map(([key, limit]) => {
    const value = input[key];
    if (typeof value !== 'string' || !value.trim() || value.length > limit) errors.push('Record a valid ' + label + ' ' + key + '.');
    return [key, typeof value === 'string' ? value.trim() : ''];
  }));
}

export function validateReviewExtraction(input) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {ok:false, errors:['Invalid research data extraction.'], value:null};
  if (Object.keys(input).some(key => !['study_design','population','results'].includes(key))) errors.push('Unknown extraction field.');
  const study = fields({ study_design: input.study_design, population: input.population }, EXTRACTION_STUDY_FIELDS, 'study', errors);
  const results = [];
  if (!Array.isArray(input.results) || input.results.length < 1 || input.results.length > EXTRACTION_RESULT_LIMIT) errors.push('Record between 1 and 10 extracted results.');
  else for (const result of input.results) {
    const checked = fields(result, EXTRACTION_RESULT_FIELDS, 'result', errors);
    if (checked) results.push(checked);
  }
  return {ok:errors.length===0, errors, value:{...study,results}};
}

// Key order is irrelevant; result order and uncommitted edits are significant.
export function extractionDraftKey(input) {
  if (input == null) return null;
  if (typeof input !== 'object' || Array.isArray(input)) return input;
  return {
    study_design:input.study_design ?? '',
    population:input.population ?? '',
    results:Array.isArray(input.results) ? Array.from(input.results, row => row && typeof row === 'object' && !Array.isArray(row)
      ? Object.fromEntries(Object.keys(EXTRACTION_RESULT_FIELDS).map(key=>[key,row[key] ?? ''])) : row ?? null) : input.results ?? null,
  };
}

import { reviewScreeningFlow } from './literature-review-flow.mjs';
import { validateReviewExtraction } from './literature-review-extraction.mjs';

/** Descriptive, publication-level result inventory, never a pooled estimate. */
export function buildReviewResultMatrix(protocol, papers) {
  const unavailable = reason => ({ available: /** @type {const} */ (false), reason });
  if (!Array.isArray(papers)) return unavailable('Publication records unavailable.');
  const byId = new Map();
  for (const paper of papers) {
    if (!paper || typeof paper.id !== 'string' || !paper.id.trim() || byId.has(paper.id)) return unavailable('Resolve invalid or duplicate publication identities.');
    byId.set(paper.id, paper);
  }
  const flow = reviewScreeningFlow(protocol, [...byId.keys()]);
  if (!flow.available) return unavailable(flow.reason);
  const rows = [];
  let publicationsWithExtraction = 0;
  for (const record of protocol.screening) {
    if (record.data_extraction == null) continue;
    if (record.decision !== 'include' || record.full_text_decision !== 'include') return unavailable('Extraction exists for a record without full-text inclusion.');
    const checked = validateReviewExtraction(record.data_extraction);
    if (!checked.ok) return unavailable('Complete or correct all researcher-authored extractions first.');
    const paper = byId.get(record.paper_id);
    const { study_design, population, results } = /** @type {{study_design:string,population:string,results:Record<string,string>[]}} */ (checked.value);
    publicationsWithExtraction++;
    for (const [index,result] of results.entries()) {
      rows.push({ paper_id: record.paper_id, title: typeof paper.title === 'string' ? paper.title : '', doi: typeof paper.doi === 'string' ? paper.doi : '', result_number: index+1, study_design, population, outcome: result.outcome, timepoint: result.timepoint, comparison: result.comparison, reported_result: result.reported_result, source_location: result.source_location });
    }
  }
  return { available: /** @type {const} */ (true), rows, publicationsWithExtraction, fullTextIncluded: flow.counts.fullTextIncluded,
    limitation: 'Researcher-transcribed result records, not independently verified. Multiple publications may describe the same study, and outcomes may not be comparable. No automatic effect-size calculation or pooling.' };
}

export function reviewResultMatrixCsv(matrix) {
  if (!matrix?.available || !Array.isArray(matrix.rows) || !matrix.rows.length) throw new Error('No valid extracted results to export.');
  const fields = ['paper_id','title','doi','result_number','study_design','population','outcome','timepoint','comparison','reported_result','source_location'];
  const cell = value => {
    let text = String(value ?? '');
    if (/^[\s\uFEFF]*[=+@\t\r-]/u.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"','""') + '"';
  };
  return [fields.join(','), ...matrix.rows.map(row => fields.map(key=>cell(row[key])).join(','))].join('\r\n')+'\r\n';
}

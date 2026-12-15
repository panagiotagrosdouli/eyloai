import { createHash } from 'node:crypto';
import { benchmarkCandidateRecords, canonicalRecordId } from './discovery-metrics.mjs';

export const snapshotHash = snapshot => createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
const keyOf = (queryId, recordId) => JSON.stringify([queryId, recordId]);
const hash = value => createHash('sha256').update(value).digest('hex');
const validGrade = grade => Number.isInteger(grade) && grade >= 0 && grade <= 2;
const validReviewer = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value) && value.toLowerCase() !== 'agreement';

function pool(snapshot) {
  if (!Array.isArray(snapshot?.queries) || !snapshot.queries.length) throw new Error('Empty snapshot');
  if (snapshot.requested_ids && JSON.stringify(snapshot.requested_ids) !== JSON.stringify(snapshot.queries.map(q => q.id))) throw new Error('Incomplete retrieval snapshot');
  const ids = new Set();
  const records = new Map();
  for (const q of snapshot.queries) {
    if (typeof q.id !== 'string' || !q.id || ids.has(q.id) || !Array.isArray(q.results)) throw new Error('Invalid query');
    ids.add(q.id);
    if (q.source_status && (!Array.isArray(q.source_status) || !q.source_status.some(s => s.status === 'available'))) throw new Error('Unavailable retrieval cannot be reviewed');
    for (const record of benchmarkCandidateRecords(q.results, q.candidate_pool)) {
      const record_id = canonicalRecordId(record);
      const key = keyOf(q.id, record_id);
      if (!records.has(key)) records.set(key, { query_id: q.id, query: q.query || '', record_id, title: record.title || '', year: record.year ?? null, url: record.url || '' });
    }
  }
  if (!records.size) throw new Error('No records to review');
  return records;
}

export function independentTemplate(snapshot, reviewer) {
  if (!validReviewer(reviewer)) throw new Error('Use a pseudonymous reviewer ID');
  const digest = snapshotHash(snapshot);
  const items = [...pool(snapshot)].sort(([a], [b]) => hash(JSON.stringify([digest, reviewer, a])).localeCompare(hash(JSON.stringify([digest, reviewer, b]))));
  return { snapshot_sha256: digest, reviewer, rubric: { 0: 'Not relevant', 1: 'Partially relevant', 2: 'Directly relevant' }, warning: 'Independent review; do not consult the other reviewer or original result ordering. Source URLs may reveal the provider. No grades are inferred.', judgments: items.map(([, item]) => ({ ...item, grade: null, annotator: reviewer, note: '' })) };
}

function checkedLabels(snapshot, payload, expected) {
  if (payload?.snapshot_sha256 !== snapshotHash(snapshot) || !validReviewer(payload.reviewer) || !Array.isArray(payload.judgments)) throw new Error('Invalid reviewer file or snapshot mismatch');
  const labels = new Map();
  for (const row of payload.judgments) {
    const key = keyOf(row.query_id, row.record_id);
    if (!expected.has(key) || labels.has(key) || row.annotator !== payload.reviewer || !validGrade(row.grade) || typeof row.note !== 'string' || !row.note.trim()) throw new Error('Invalid, duplicate or unjudged reviewer record');
    const frozen = expected.get(key);
    // Bind the displayed evidence to the same frozen record as its grade.
    for (const field of ['query', 'title', 'year', 'url']) {
      if (row[field] !== frozen[field]) throw new Error(`Altered review record metadata: ${field}`);
    }
    labels.set(key, row);
  }
  if (labels.size !== expected.size) throw new Error('Incomplete reviewer labels');
  return labels;
}

export function compareReviews(snapshot, first, second) {
  const expected = pool(snapshot);
  const a = checkedLabels(snapshot, first, expected);
  const b = checkedLabels(snapshot, second, expected);
  if (first.reviewer.toLowerCase() === second.reviewer.toLowerCase()) throw new Error('Two distinct reviewers required');
  const matrix = Array.from({ length: 3 }, () => [0, 0, 0]);
  const judgments = [];
  let agreements = 0;
  for (const [key, record] of expected) {
    const left = a.get(key), right = b.get(key);
    matrix[left.grade][right.grade]++;
    const agrees = left.grade === right.grade;
    if (agrees) agreements++;
    judgments.push({ ...record, grade: agrees ? left.grade : null, annotator: agrees ? 'agreement' : '', note: agrees ? 'Independent ratings agree; see retained original reviews.' : '', independent_grades: [left.grade, right.grade] });
  }
  const n = judgments.length;
  let observed = 0, expectedDisagreement = 0;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const weight = ((i - j) / 2) ** 2;
      observed += weight * matrix[i][j] / n;
      const rowTotal = matrix[i].reduce((sum, value) => sum + value, 0);
      const colTotal = matrix.reduce((sum, row) => sum + row[j], 0);
      expectedDisagreement += weight * rowTotal * colTotal / (n * n);
    }
  }
  return { snapshot_sha256: snapshotHash(snapshot), reviewers: [first.reviewer, second.reviewer], review_sha256: [snapshotHash(first), snapshotHash(second)], agreement: { records: n, exact_agreement: agreements / n, disagreements: n - agreements, quadratic_weighted_kappa: expectedDisagreement > 0 ? 1 - observed / expectedDisagreement : null, confusion_matrix: matrix }, warning: 'Resolve all null grades independently with an adjudicator and justification. Agreement does not establish scientific accuracy or authenticate reviewers.', judgments };
}

export function finalizeReviews(snapshot, first, second, adjudication) {
  const comparison = compareReviews(snapshot, first, second);
  if (adjudication?.snapshot_sha256 !== comparison.snapshot_sha256 || JSON.stringify(adjudication.review_sha256) !== JSON.stringify(comparison.review_sha256) || !validReviewer(adjudication.adjudicator) || comparison.reviewers.some(reviewer => reviewer.toLowerCase() === adjudication.adjudicator.toLowerCase()) || !Array.isArray(adjudication.judgments)) throw new Error('Invalid adjudication or non-independent adjudicator');
  const expected = new Map(comparison.judgments.map(row => [keyOf(row.query_id, row.record_id), row]));
  const resolved = new Map();
  for (const row of adjudication.judgments) {
    const key = keyOf(row.query_id, row.record_id);
    const original = expected.get(key);
    if (!original || resolved.has(key) || original.grade !== null || !validGrade(row.grade) || typeof row.note !== 'string' || !row.note.trim()) throw new Error('Invalid adjudication record');
    resolved.set(key, row);
  }
  if (resolved.size !== comparison.agreement.disagreements) throw new Error('Unresolved reviewer disagreements');
  return { ...comparison, warning: 'Adjudicated ratings supplied by named pseudonyms; human identity is not authenticated.', adjudicator: adjudication.adjudicator, adjudication_sha256: snapshotHash(adjudication), judgments: comparison.judgments.map(row => {
    const decision = resolved.get(keyOf(row.query_id, row.record_id));
    return decision ? { ...row, grade: decision.grade, annotator: adjudication.adjudicator, note: decision.note } : row;
  }) };
}

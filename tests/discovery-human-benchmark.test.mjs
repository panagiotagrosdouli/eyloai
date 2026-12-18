import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalRecordId, precisionAtK, dcgAtK, ndcgAtK, evaluateQuery, summarize } from '../scripts/lib/discovery-metrics.mjs';

test('precision@5 divides by five even when fewer records were returned', () => {
  assert.equal(precisionAtK([2, 2, 0]), 0.4);
  assert.equal(precisionAtK([2, 2, 2, 2, 2]), 1);
});
test('graded nDCG equals one for ideal ranking and decreases for inversions', () => {
  assert.equal(ndcgAtK([2, 1, 0], [2, 1, 0]), 1);
  assert.ok(ndcgAtK([0, 1, 2], [2, 1, 0]) < 1);
  assert.equal(ndcgAtK([0, 0], [0, 0]), 0);
  assert.ok(dcgAtK([2, 1]) > dcgAtK([1, 2]));
});
test('canonical DOI normalizes resolver URLs without losing version suffix', () => {
  assert.equal(canonicalRecordId({ doi: 'HTTPS://DOI.ORG/10.1000/ABC.v2' }), 'doi:10.1000/abc.v2');
  assert.equal(canonicalRecordId({ id: 'OPENALEX:W123' }), 'id:openalex:w123');
});
test('evaluation refuses unjudged returned records instead of counting them as irrelevant', () => {
  assert.throws(() => evaluateQuery({ results: [{ id: 'a' }], judgments: [] }), /Unjudged/);
});
test('evaluation detects duplicate judgments and wrong grades', () => {
  assert.throws(() => evaluateQuery({ results: [], judgments: [
    { record_id: 'id:a', grade: 2 }, { record_id: 'id:a', grade: 1 },
  ] }), /Duplicate/);
  assert.throws(() => evaluateQuery({ results: [], judgments: [
    { record_id: 'id:a', grade: null },
  ] }), /Grades/);
});
test('evaluation computes precision, normalized gain and duplicate rate', () => {
  const rows = [{ id: 'A', source_index: 'OpenAlex' }, { id: 'A', source_index: 'OpenAlex' }, { id: 'B', source_index: 'Crossref' }];
  const judged = [{ record_id: 'id:a', grade: 2 }, { record_id: 'id:b', grade: 1 }];
  const result = evaluateQuery({ results: rows, judgments: judged });
  assert.equal(result.precision_at_5, 0.2);
  assert.equal(result.duplicates_at_10, 1);
  assert.equal(result.sources_at_10, 2);
});
test('summary reports mean values without treating missing cases as success', () => {
  const s = summarize([{ precision_at_5: 1, ndcg_at_10: 0.5, zero_results: false }, { precision_at_5: 0, ndcg_at_10: 0, zero_results: true }]);
  assert.equal(s.precision_at_5, 0.5);
  assert.equal(s.zero_result_rate, 0.5);
});

test('single-snapshot scoring rejects grades outside the retrieved top-ten pool', () => {
  const results = [{ id: 'a' }, { id: 'b' }];
  const judgments = [{ record_id: 'id:a', grade: 1 }, { record_id: 'id:b', grade: 0 }];
  assert.equal(evaluateQuery({ results, judgments }).ndcg_at_10, 1);
  assert.throws(() => evaluateQuery({ results, judgments: [...judgments, { record_id: 'id:foreign', grade: 2 }] }), /outside the frozen top-10 pool/);
  const extended = Array.from({ length: 11 }, (_, i) => ({ id: 'p' + i }));
  const labels = extended.map(row => ({ record_id: 'id:' + row.id, grade: 2 }));
  assert.throws(() => evaluateQuery({ results: extended, judgments: labels }), /outside the frozen top-10 pool/);
  assert.equal(evaluateQuery({ results: extended, judgments: labels.slice(0, 10) }).precision_at_10, 1);
  assert.throws(() => evaluateQuery({ results: [], judgments: [{ record_id: 'id:a', grade: 2 }] }), /outside the frozen/);
  assert.equal(evaluateQuery({ results: [], judgments: [] }).zero_results, true);
});

test('explicit frozen comparative pool controls ideal DCG and requires all labels', () => {
  const results = [{ id: 'a' }, { id: 'a' }, { id: 'b' }];
  const candidate_pool = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const judgments = [{ record_id: 'id:a', grade: 1 }, { record_id: 'id:b', grade: 0 }, { record_id: 'id:c', grade: 2 }];
  const row = evaluateQuery({ results, candidate_pool, judgments });
  assert.equal(row.judgment_pool, 'explicit-comparative');
  assert.equal(row.judgment_pool_size, 3);
  assert.equal(row.duplicates_at_10, 1);
  assert.ok(Math.abs(row.ndcg_at_10 - 1 / (3 + 1 / Math.log2(3))) < 1e-12);
  assert.throws(() => evaluateQuery({ results, candidate_pool, judgments: judgments.slice(0, 2) }), /Unjudged comparative pool/);
  assert.throws(() => evaluateQuery({ results, candidate_pool, judgments: [...judgments, { record_id: 'id:d', grade: 0 }] }), /outside the frozen comparative pool/);
  assert.throws(() => evaluateQuery({ results, candidate_pool: candidate_pool.slice(1), judgments }), /Retrieved record missing/);
  assert.throws(() => evaluateQuery({ results, candidate_pool: [...candidate_pool, { id: 'A' }], judgments }), /Duplicate frozen pool/);
  assert.throws(() => evaluateQuery({ results, candidate_pool: null, judgments }), /must be an array/);
  assert.equal(evaluateQuery({ results: [], candidate_pool, judgments }).ndcg_at_10, 0);
});

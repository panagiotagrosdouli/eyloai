import test from 'node:test';
import assert from 'node:assert/strict';
import { independentTemplate, compareReviews, finalizeReviews } from '../scripts/lib/discovery-independent-review.mjs';

const snapshot = { queries: [{ id: 'q1', query: 'example', results: [{ id: 'a', title: 'A', source_index: 'A' }, { id: 'b', title: 'B' }, { id: 'c', title: 'C' }, { id: 'a', title: 'duplicate' }] }] };
function review(reviewer, grades) {
  const packet = independentTemplate(snapshot, reviewer);
  packet.judgments = packet.judgments.map(row => ({ ...row, grade: grades[row.record_id], note: 'Synthetic fixture only' }));
  return packet;
}
const a = review('r1', { 'id:a': 2, 'id:b': 1, 'id:c': 0 });
const b = review('r2', { 'id:a': 2, 'id:b': 0, 'id:c': 0 });

test('review packets have unique records, no rank or source index, and no fabricated labels', () => {
  const packet = independentTemplate(snapshot, 'r1');
  assert.equal(packet.judgments.length, 3);
  assert.ok(packet.judgments.every(row => row.grade === null && !('source_index' in row) && !('rank' in row)));
  assert.deepEqual(packet, independentTemplate(snapshot, 'r1'));
});
test('compare reports agreement and requires explicit adjudication', () => {
  const result = compareReviews(snapshot, a, b);
  assert.equal(result.agreement.exact_agreement, 2 / 3);
  assert.equal(result.agreement.disagreements, 1);
  assert.ok(Math.abs(result.agreement.quadratic_weighted_kappa - 0.8) < 1e-12);
  assert.equal(result.judgments.find(row => row.record_id === 'id:b').grade, null);
  const adjudication = { snapshot_sha256: result.snapshot_sha256, review_sha256: result.review_sha256, adjudicator: 'r3', judgments: [{ query_id: 'q1', record_id: 'id:b', grade: 1, note: 'Synthetic decision' }] };
  const final = finalizeReviews(snapshot, a, b, adjudication);
  assert.equal(final.judgments.find(row => row.record_id === 'id:b').annotator, 'r3');
  assert.equal(final.judgments.find(row => row.record_id === 'id:b').grade, 1);
  assert.throws(() => finalizeReviews(snapshot, a, b, { ...adjudication, judgments: [] }), /Unresolved/);
  assert.throws(() => finalizeReviews(snapshot, a, b, { ...adjudication, adjudicator: 'r1' }), /adjudicator/);
});
test('rejects duplicate, missing, unjudged and altered review input', () => {
  assert.throws(() => compareReviews(snapshot, a, a), /distinct/);
  assert.throws(() => compareReviews(snapshot, a, { ...b, judgments: b.judgments.slice(1) }), /Incomplete/);
  assert.throws(() => compareReviews(snapshot, a, independentTemplate(snapshot, 'r2')), /unjudged/);
  assert.throws(() => compareReviews(snapshot, a, { ...b, judgments: [...b.judgments, b.judgments[0]] }), /duplicate/);
  assert.throws(() => compareReviews({ ...snapshot, changed: true }, a, b), /snapshot mismatch/);
});
test('degenerate agreement leaves kappa undefined rather than fabricating a score', () => {
  const grades = { 'id:a': 2, 'id:b': 2, 'id:c': 2 };
  assert.equal(compareReviews(snapshot, review('r1', grades), review('r2', grades)).agreement.quadratic_weighted_kappa, null);
});

test('rejects altered displayed evidence even if the snapshot hash and record IDs match', () => {
  for (const [field, value] of [['query', 'different question'], ['title', 'different paper'], ['year', 2025], ['url', 'https://example.test/other']]) {
    const changed = { ...b, judgments: b.judgments.map((row, i) => i === 0 ? { ...row, [field]: value } : row) };
    assert.throws(() => compareReviews(snapshot, a, changed), /Altered review record metadata/);
  }
  const missing = { ...b, judgments: b.judgments.map((row, i) => {
    if (i !== 0) return row;
    const copy = { ...row };
    delete copy.title;
    return copy;
  }) };
  assert.throws(() => compareReviews(snapshot, a, missing), /Altered review record metadata/);
  assert.doesNotThrow(() => compareReviews(snapshot, a, { ...b, judgments: [...b.judgments].reverse() }));
});

test('rejects reserved and case-equivalent reviewer identities', () => {
  assert.throws(() => independentTemplate(snapshot, 'agreement'), /reviewer ID/);
  assert.throws(() => independentTemplate(snapshot, 'Agreement'), /reviewer ID/);
  const same = review('R1', { 'id:a': 2, 'id:b': 1, 'id:c': 0 });
  assert.throws(() => compareReviews(snapshot, a, same), /distinct/);
  const comparison = compareReviews(snapshot, a, b);
  const adjudication = { snapshot_sha256: comparison.snapshot_sha256, review_sha256: comparison.review_sha256, adjudicator: 'R1', judgments: [{ query_id: 'q1', record_id: 'id:b', grade: 1, note: 'Synthetic decision' }] };
  assert.throws(() => finalizeReviews(snapshot, a, b, adjudication), /adjudicator/);
});

test('comparative annotation includes the exact frozen candidate union and rejects incomplete or foreign reviews', () => {
  const pooled = { queries: [{ id: 'q1', query: 'example', results: [{ id: 'a', title: 'A' }], candidate_pool: [{ id: 'a', title: 'A' }, { id: 'b', title: 'Comparator-only B' }] }] };
  const make = reviewer => {
    const packet = independentTemplate(pooled, reviewer);
    return { ...packet, judgments: packet.judgments.map(row => ({ ...row, grade: 1, note: 'Synthetic fixture' })) };
  };
  const left = make('r1'), right = make('r2');
  assert.deepEqual(left.judgments.map(row => row.record_id).sort(), ['id:a', 'id:b']);
  assert.equal(compareReviews(pooled, left, right).agreement.records, 2);
  assert.throws(() => compareReviews(pooled, left, { ...right, judgments: right.judgments.slice(0, 1) }), /Incomplete/);
  assert.throws(() => compareReviews(pooled, left, { ...right, judgments: [...right.judgments, { ...right.judgments[0], record_id: 'id:outside' }] }), /Invalid/);
  assert.throws(() => independentTemplate({ queries: [{ ...pooled.queries[0], candidate_pool: [{ id: 'b' }] }] }, 'r1'), /Retrieved record missing/);
});

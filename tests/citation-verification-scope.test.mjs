import test from 'node:test';
import assert from 'node:assert/strict';
import { citationVerificationScopeKey } from '../src/lib/citation-verification-scope.mjs';

const paper = { id: 'paper-1', project_id: 'project-1', doi: '10.1234/abc', title: 'Title', authors: 'A Smith', year: 2024 };
const key = citationVerificationScopeKey('owner-1', paper);
test('verification state identity changes with the account or any compared field', () => {
  assert.notEqual(citationVerificationScopeKey('owner-2', paper), key);
  assert.notEqual(citationVerificationScopeKey(null, paper), key);
  for (const [field, value] of Object.entries({ id: 'paper-2', project_id: 'project-2', doi: '10.1234/def', title: 'Revised title', authors: 'B Smith', year: 2025, url: 'https://pubmed.ncbi.nlm.nih.gov/123/' })) {
    assert.notEqual(citationVerificationScopeKey('owner-1', { ...paper, [field]: value }), key, field);
  }
});
test('equivalent snapshots preserve identity while unrelated display fields do not reset it', () => {
  assert.equal(citationVerificationScopeKey('owner-1', { ...paper }), key);
  assert.equal(citationVerificationScopeKey('owner-1', { ...paper, summary: 'Updated summary', open_access: true }), key);
});
test('structured key avoids delimiter collisions and does not serialize arbitrary metadata objects', () => {
  assert.notEqual(citationVerificationScopeKey('a|b', { id: 'c' }), citationVerificationScopeKey('a', { id: 'b|c' }));
  const invalid = citationVerificationScopeKey('owner-1', { ...paper, title: { secret: 'private value' }, year: Infinity });
  assert.equal(JSON.parse(invalid)[4], null);
  assert.equal(JSON.parse(invalid)[6], null);
  assert.ok(!invalid.includes('private value'));
  assert.doesNotThrow(() => citationVerificationScopeKey(undefined, undefined));
});

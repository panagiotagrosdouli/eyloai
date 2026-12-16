import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deriveResearchSearchSuggestions } from '../src/lib/for-you-search-suggestions.mjs';

test('research starting points preserve explicit provenance and deduplicate normalized queries', () => {
  const result = deriveResearchSearchSuggestions({ interests: '  Robotics ; climate adaptation', searches: [{ query: 'ROBOTICS' }, { query: '  soft   robotics ' }] });
  assert.deepEqual(result.map(x => [x.query, x.reason]), [['Robotics', 'Saved research interest'], ['climate adaptation', 'Saved research interest'], ['soft robotics', 'Recent search']]);
  assert.equal(result[2].href, '/workspace/literature-search?q=soft%20robotics');
});

test('research starting points are bounded, ignore malformed values and encode query syntax', () => {
  const result = deriveResearchSearchSuggestions({ interests: [null, {}, 'x', 'abc&next=/notes', 'z'.repeat(300), 'one', 'two', 'three', 'four'] });
  assert.equal(result.length, 5);
  assert.equal(result[0].href, '/workspace/literature-search?q=abc%26next%3D%2Fnotes');
  assert.equal(result[1].query.length, 180);
  assert.deepEqual(deriveResearchSearchSuggestions({ interests: {}, searches: [null, { query: 42 }] }), []);
});

test('For You suggestions use owner-scoped reads and user-selected navigation, without provider calls', () => {
  const source = readFileSync(new URL('../src/components/eyra/ForYouSearchSuggestions.jsx', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../src/pages/ForYou.jsx', import.meta.url), 'utf8');
  assert.match(source, /<PrivateSearchSuggestions key=\{user.id\} ownerId=\{user.id\}/);
  assert.match(source, /SearchHistory.list\('-created_date', 20, ownerId\)/);
  assert.match(source, /current\?\.id !== ownerId/);
  assert.match(source, /<Link to=\{item.href\}/);
  assert.doesNotMatch(source, /InvokeLLM|searchAllPapers|fetch\(/);
  assert.match(page, /<ForYouSearchSuggestions \/>/);
});

test('Unicode query boundaries and malformed saved strings do not hide valid suggestions', () => {
  const long = 'a'.repeat(179) + '😀 research';
  const result = deriveResearchSearchSuggestions({ interests: [long, 'robotics'] });
  assert.equal(result.length, 2);
  assert.equal(result[0].query, 'a'.repeat(179) + '😀');
  assert.equal(Array.from(result[0].query).length, 180);
  assert.equal(decodeURIComponent(result[0].href.split('?q=')[1]), result[0].query);
  assert.equal(result[1].query, 'robotics');
  const malformed = 'broken ' + String.fromCharCode(0xd800);
  assert.deepEqual(deriveResearchSearchSuggestions({
    interests: [malformed, 'robotics'], searches: [{ query: 'climate adaptation' }],
  }).map(item => item.query), ['robotics', 'climate adaptation']);
});

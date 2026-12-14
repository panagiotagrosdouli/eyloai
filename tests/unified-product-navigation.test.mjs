import test from 'node:test';
import assert from 'node:assert/strict';
import { DIRECTORY, directoryKeywordsByPath, matchesIntent, normalizeNavigationText, rankDirectoryTools, scoreNavigationSearch, toolHref } from '../src/lib/product-directory.mjs';

test('Greek accents, final sigma, capitalization and punctuation normalize consistently', () => {
  assert.equal(normalizeNavigationText('  ΒΙΒΛΙΟΓΡΑΦΊΑ / Πηγές  '), normalizeNavigationText('βιβλιογραφια πηγεσ'));
  assert.equal(normalizeNavigationText(null), '');
});
test('bilingual aliases and multiword intent find the corresponding saved tools', () => {
  for (const [query, slug] of [['βιβλιογραφική ανασκόπηση', 'literature-review'], ['θέλω να κάνω στατιστική ανάλυση'.replace('κάνω ', ''), 'data-lab'], ['ερευνητικό κενό', 'research-gaps'], ['ΧΡΗΜΑΤΟΔΌΤΗΣΗ', 'funding'], ['study plan', 'study-planner'], ['PRISMA', 'literature-review']]) {
    assert.ok(rankDirectoryTools(DIRECTORY, query).some(item => item.slug === slug), query);
  }
  assert.equal(rankDirectoryTools(DIRECTORY, 'nonexistentxyz').length, 0);
});
test('exact product titles outrank aliases and empty queries preserve directory order', () => {
  const items = [{ title: 'Calendar guide', slug: 'guide', description: 'Calendar' }, { title: 'Calendar', slug: 'calendar' }];
  assert.deepEqual(rankDirectoryTools(items, 'calendar').map(item => item.slug), ['calendar','guide']);
  assert.deepEqual(rankDirectoryTools(items, ' '), items);
  assert.equal(matchesIntent(items[0], 'calendar'), true);
});
test('command center keeps every alias for routes shared by multiple directory entries', () => {
  const byPath = directoryKeywordsByPath(DIRECTORY);
  assert.ok(scoreNavigationSearch(byPath.get('/projects'), 'διπλωματική') > 0);
  assert.ok(scoreNavigationSearch(byPath.get('/projects'), 'έργα') > 0);
  assert.ok(scoreNavigationSearch(byPath.get('/library'), 'understand scientific paper') > 0);
  assert.ok(scoreNavigationSearch(byPath.get('/library'), 'βιβλιοθήκη') > 0);
  assert.equal(byPath.size, new Set(DIRECTORY.map(toolHref)).size);
});
test('shared scoring stays within cmdk bounds and rejects unrelated multi-term searches', () => {
  assert.equal(scoreNavigationSearch('abc def', 'abc def'), 1);
  assert.equal(scoreNavigationSearch('abc def', 'abc xyz'), 0);
  assert.ok(scoreNavigationSearch('scientific publication', 'publication scientific') > 0);
  assert.equal(scoreNavigationSearch('abc', 'please'), 0);
});

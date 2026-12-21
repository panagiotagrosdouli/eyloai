import test from 'node:test';
import assert from 'node:assert/strict';
import { DIRECTORY, directoryGroupOrder, resolveDirectoryTool, directoryKeywordsByPath, matchesIntent, normalizeNavigationText, rankDirectoryTools, scoreNavigationSearch, toolHref } from '../src/lib/product-directory.mjs';

test('Greek accents, final sigma, capitalization and punctuation normalize consistently', () => {
  assert.equal(normalizeNavigationText('  ΒΙΒΛΙΟΓΡΑΦΊΑ / Πηγές  '), normalizeNavigationText('βιβλιογραφια πηγεσ'));
  assert.equal(normalizeNavigationText(null), '');
});
test('bilingual aliases and multiword intent find the corresponding saved tools', () => {
  for (const [query, slug] of [['βιβλιογραφική ανασκόπηση', 'literature-review'], ['θέλω να κάνω στατιστική ανάλυση', 'data-lab'], ['ερευνητικό κενό', 'research-gaps'], ['ΧΡΗΜΑΤΟΔΌΤΗΣΗ', 'funding'], ['study plan', 'study-planner'], ['PRISMA', 'literature-review']]) {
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
  assert.ok(scoreNavigationSearch(byPath.get('/tools/thesis-studio'), 'διπλωματική') > 0);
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

import { readFileSync } from 'node:fs';
import { PRODUCT_DESTINATIONS, PROJECT_DESTINATIONS, contextualToolPath, projectDestination } from '../src/lib/product-destinations.mjs';
import { matchingProductNames } from '../src/lib/product-directory.mjs';

test('all 77 names with or without EYLO identify their actual host and exact matched product', () => {
  for (const [, name, slug] of PRODUCT_DESTINATIONS) {
    for (const query of [name, name.replace(/^EYLO /, '').toLowerCase()]) {
      const [host] = rankDirectoryTools(DIRECTORY, query);
      assert.equal(host.slug, slug, query);
      assert.deepEqual(matchingProductNames(host.slug, query), [name]);
    }
  }
});

test('shared hosts only show relevant registered aliases and never echo arbitrary input', () => {
  assert.deepEqual(matchingProductNames('data-lab', 'survey'), ['Survey Analytics']);
  assert.deepEqual(matchingProductNames('data-lab', '   '), []);
  assert.deepEqual(matchingProductNames('home', 'unknown task'), []);
  assert.deepEqual(matchingProductNames('__proto__', 'EYLO'), []);
});

test('all 77 matrix names resolve first to their mapped workspace in both search indexes', () => {
  const { products } = JSON.parse(readFileSync(new URL('../docs/integration/product-matrix.json', import.meta.url), 'utf8'));
  assert.equal(products.length, 77);
  assert.deepEqual(products.map(p => [p.id, p.name, p.directory_slug]), PRODUCT_DESTINATIONS);
  const keywords = directoryKeywordsByPath(DIRECTORY);
  for (const [, name, slug] of PRODUCT_DESTINATIONS) {
    const [match] = rankDirectoryTools(DIRECTORY, name);
    assert.equal(match?.slug, slug, name);
    assert.ok(scoreNavigationSearch(keywords.get(toolHref(match)), name) > 0, name);
  }
  assert.equal(new Set(DIRECTORY.map(item => item.slug)).size, DIRECTORY.length);
});

test('project context is restricted to known destinations and valid project routes', () => {
  const id = '10000000-0000-4000-8000-000000000001';
  const base = '/projects/' + id;
  for (const item of PROJECT_DESTINATIONS) {
    assert.equal(contextualToolPath(item.href, base + '/research/journal'), base + item.suffix);
    assert.equal(contextualToolPath(item.href, '/projects'), item.href);
    assert.equal(contextualToolPath(item.href, base + 'extra'), item.href);
  }
  assert.equal(projectDestination('journal', '../private'), null);
  assert.equal(projectDestination('__proto__', id), null);
  assert.equal(contextualToolPath('/library', base), '/library?project_id=' + id);
  assert.equal(contextualToolPath('/tools/methodology', base), '/tools/methodology?project_id=' + id);
  for (const path of ['/library?q=words', '/search', '/settings', '/projects', '/opportunities']) {
    assert.equal(contextualToolPath(path, base), path);
  }
  assert.equal(rankDirectoryTools(DIRECTORY, 'αναπαραγωγιμοτητα')[0].slug, 'reproducibility');
});

test('directory deep links and visible result order agree for all product names', () => {
  for (const [, name, slug] of PRODUCT_DESTINATIONS) {
    const matches = rankDirectoryTools(DIRECTORY, name);
    const [category] = directoryGroupOrder(matches, name);
    const first = matches.find(item => item.category === category);
    assert.equal(first.slug, slug, name);
    const resolved = resolveDirectoryTool(slug);
    assert.equal(resolved.redirect ?? '/tools/' + slug, toolHref(first), name);
    if (!resolved.redirect) assert.ok(['personal', 'project', 'personal-project'].includes(first.kind));
  }
  assert.equal(resolveDirectoryTool('teams').redirect, '/collaboration/teams');
  assert.equal(resolveDirectoryTool('eyra').redirect, '/home?eyra=open');
  assert.equal(resolveDirectoryTool('../profile'), null);
  assert.equal(resolveDirectoryTool('__proto__'), null);
});

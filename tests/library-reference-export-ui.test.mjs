import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/pages/Library.jsx', import.meta.url), 'utf8');

test('authenticated Library exports filtered saved papers, not unrequested unfiltered records', () => {
  assert.match(source, /const filteredPapers = focusedPaperId[\s\S]*?: filter\(papers, \['title', 'authors', 'source', 'tags'\]\)/);
  assert.match(source, /toBibTeX\(filteredPapers\)/);
  assert.match(source, /toRIS\(filteredPapers\)/);
  assert.match(source, /filteredPapers\.slice\(0, visibleCount\)\.map/);
  assert.doesNotMatch(source, /filter\(papers, \['title', 'authors', 'source', 'tags'\]\)\.map/);
  assert.match(source, /Export BibTeX/);
  assert.match(source, /Export RIS/);
  assert.match(source, /eylo-saved-papers\.bib/);
  assert.match(source, /eylo-saved-papers\.ris/);
});

test('all Library external actions reject executable or credential-bearing URLs', () => {
  for (const field of ['p.url', 'r.profile_url', 'o.url']) assert.ok(source.includes(`isSafeLiteratureSourceUrl(${field})`));
});

test('citation export is disabled on failed collection loads and warns metadata is unverified', () => {
  assert.match(source, /failedCollections\.includes\('papers'\)/);
  assert.match(source, /if \(loading \|\| failedCollections\.includes\('papers'\) \|\| !filteredPapers\.length\) return/);
  assert.match(source, /Metadata are not automatically Crossref-verified/);
});

test('focused publication view cannot be hidden by an earlier query or another collection tab', () => {
  assert.match(source, /const tab = focusedPaperId \? 'papers' : selectedTab/);
  assert.match(source, /setSearchTerm\(focusedPaperId \? '' : searchParams\.get\('q'\) \|\| ''\)/);
  assert.match(source, /const filteredPapers = focusedPaperId\s*\? withinProject\(papers\)\.filter\(paper => String\(paper\.id\) === focusedPaperId\)/);
  assert.match(source, /if \(focusedPaperId\) \{ allParams\.delete\('q'\); allParams\.delete\('tab'\); \}/);
  assert.match(source, /!focusedPaperId && <><p[^>]*>Loaded records in this view<\/p>/);
  assert.match(source, /<\/div><\/>\}\s*\{loading \? \(/);
});
test('loaded Library counts are bounded and unavailable values are not invented', () => {
  assert.match(source, /Loaded records in this view/);
  assert.match(source, /hasMore\[s\.key\] \? '\+' : ''/);
  assert.match(source, /loading \|\| failedCollections\.includes\(t\.key\) \? '—'/);
  assert.match(source, /Number\.isFinite\(r\.works_count\)/);
  assert.match(source, /Number\.isFinite\(r\.citation_count\)/);
});

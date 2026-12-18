import test from 'node:test';
import assert from 'node:assert/strict';
import { auditReviewMethods } from '../src/lib/literature-review-methods-audit.mjs';

test('reports documentation status without implying PRISMA certification', () => {
  const result = auditReviewMethods({
    question: 'What evidence exists?',
    search_databases: 'Crossref and Europe PMC',
    search_strings: 'topic AND treatment',
    search_date: '2026-11-11',
    inclusion_criteria: 'Human studies',
    exclusion_criteria: 'Animal-only studies',
    methods_notes: 'We did not search grey literature',
    screening: [{ paper_id: 'paper-1', decision: 'include' }],
  }, { libraryRowsShown: 1 });
  assert.equal(result.recorded, 6);
  assert.equal(result.screenedDecisions, 1);
  assert.equal(result.warnings.length, 0);
  assert.match(result.note, /does not establish/);
});

test('warns of incomplete database coverage and undocumented exclusion reasons', () => {
  const result = auditReviewMethods({
    question: 'Research question',
    screening: [{ paper_id: 'a', decision: 'exclude', reason: '   ' }],
  }, { libraryRowsShown: 100, listLimit: 100 });
  assert.equal(result.recorded, 1);
  assert.ok(result.warnings.some(message => /Older saved publications remain unloaded/.test(message)));
  assert.ok(result.warnings.some(message => /missing a researcher-authored reason/.test(message)));
});

test('a completed paged Library does not keep warning that older sources are omitted', () => {
  const result = auditReviewMethods({ screening: [{ paper_id: 'a', decision: 'include' }] }, {
    libraryRowsShown: 100,
    listLimit: 100,
    hasMoreLibraryPapers: false,
  });
  assert.ok(!result.warnings.some(message => /older publications/.test(message)));
});

test('an unfinished paged Library clearly warns when older publications remain', () => {
  const result = auditReviewMethods({ screening: [{ paper_id: 'a', decision: 'include' }] }, {
    libraryRowsShown: 150,
    listLimit: 100,
    hasMoreLibraryPapers: true,
  });
  assert.ok(result.warnings.some(message => /Older saved publications remain unloaded/.test(message)));
});

test('empty or undecided screening is not treated as completed decisions', () => {
  const result = auditReviewMethods({ screening: [{ paper_id: 'a', decision: 'undecided' }] });
  assert.equal(result.screenedDecisions, 0);
  assert.ok(result.warnings.some(message => /No include or exclude/.test(message)));
});

test('counts only recorded title/abstract exclusions by exact trimmed reason', () => {
  const r = auditReviewMethods({screening:[
    {paper_id:'a',decision:'exclude',reason:' Wrong population '},
    {paper_id:'b',decision:'exclude',reason:'Wrong population'},
    {paper_id:'c',decision:'exclude',reason:'Wrong design'},
    {paper_id:'d',decision:'include',reason:'Wrong design'},
    {paper_id:'e',decision:'exclude',reason:' '},
  ]});
  assert.equal(r.exclusionReasonsAvailable,true);
  assert.deepEqual(r.exclusionReasons,[{reason:'Wrong population',count:2},{reason:'Wrong design',count:1}]);
  assert.equal(r.exclusionsWithoutReason,1);
});
test('duplicate or malformed screening logs do not produce misleading reason totals', () => {
  for (const screening of [
    [{paper_id:'a',decision:'exclude',reason:'Wrong design'},{paper_id:'a',decision:'exclude',reason:'Wrong design'}],
    [{decision:'exclude',reason:'Wrong design'}],
    [{paper_id:'a',decision:'unknown'}],
  ]) {
    const r = auditReviewMethods({screening});
    assert.equal(r.exclusionReasonsAvailable,false);
    assert.deepEqual(r.exclusionReasons,[]);
  }
});


test('invalid dates are not counted as documented search dates', () => {
  for (const search_date of ['2026-02-30', 'next week', '2026-13-01']) {
    const result = auditReviewMethods({search_date});
    assert.equal(result.entries.find(entry => entry.id === 'date').recorded, false);
    assert.ok(result.warnings.some(message => /valid calendar date/.test(message)));
  }
  assert.equal(auditReviewMethods({search_date:'2024-02-29'}).entries.find(entry => entry.id === 'date').recorded, true);
});

test('invalid logs never count malformed or duplicated decisions as completed screening', () => {
  for (const screening of [
    [{paper_id:'a',decision:'include'},{paper_id:'a',decision:'exclude',reason:'Wrong design'}],
    [{paper_id:'a',decision:'exclude',reason:123}],
    Array(2),
    Array.from({length:101}, (_, i) => ({paper_id:String(i),decision:'include'})),
    'invalid',
  ]) {
    const r = auditReviewMethods({screening});
    assert.equal(r.screeningTotalsAvailable,false);
    assert.equal(r.screenedDecisions,0);
    assert.equal(r.exclusionReasonsAvailable,false);
    assert.deepEqual(r.exclusionReasons,[]);
    assert.ok(r.warnings.some(message => /totals are unavailable/.test(message)));
    assert.ok(!r.warnings.some(message => /No include or exclude/.test(message)));
  }
});

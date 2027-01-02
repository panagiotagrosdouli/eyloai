import assert from 'node:assert/strict';
import test from 'node:test';
import { checkEyraCitationIds, isSafeEyraSourceUrl, linkEyraCitations } from '../src/lib/eyra-citation-ids.mjs';

const sources = [
  { id: 'P1', title: 'Publication 1', url: 'https://openalex.org/W100' },
  { id: 'P2', title: 'Publication 2', url: 'https://openalex.org/W200' },
  { id: 'F1', title: 'Official grant', url: 'https://example.edu/opportunity' },
];

test('only sources explicitly referenced in answer appear as citations', () => {
  const result = checkEyraCitationIds('Methodological caveat [P2]; eligibility requires review [F1].', sources);
  assert.deepEqual(result.invalidIds, []);
  assert.deepEqual(result.citedIds, ['P2', 'F1']);
  assert.deepEqual(result.citedSources.map(source => source.id), ['P2', 'F1']);
  assert.equal(result.valid, true);
});

test('invented model citation IDs must not be treated as retrieved evidence', () => {
  const result = checkEyraCitationIds('This is certain [P99]. See [R3] and [P1].', sources);
  assert.equal(result.valid, false);
  assert.deepEqual(result.invalidIds, ['P99', 'R3']);
  assert.deepEqual(result.citedSources.map(source => source.id), ['P1']);
});

test('no reference is never silently assigned to every retrieved source', () => {
  const result = checkEyraCitationIds('General methodological guidance, no indexed citations.', sources);
  assert.equal(result.valid, true);
  assert.deepEqual(result.citedSources, []);
});

test('external citations reject unsafe link schemes and embedded credentials', () => {
  for (const value of ['javascript:alert(1)', 'data:text/html,evil', 'file:///etc/passwd',
    'https://user:secret@publisher.example/paper', 'not a URL', '//publisher.example/paper']) {
    assert.equal(isSafeEyraSourceUrl(value), false, value);
  }
  assert.equal(isSafeEyraSourceUrl('https://doi.org/10.1000/example'), true);
  assert.equal(isSafeEyraSourceUrl('https://openalex.org/W100'), true);
});

test('ambiguous duplicate citation IDs fail closed without attaching either record', () => {
  const result = checkEyraCitationIds('Compare [P1] and [P2].', [
    ...sources, { id: 'P1', title: 'Conflicting publication' },
  ]);
  assert.equal(result.valid, false);
  assert.deepEqual(result.invalidIds, ['P1']);
  assert.deepEqual(result.citedSources.map(source => source.id), ['P2']);
});

test('malformed retrieval records cannot crash or validate invented citations', () => {
  const result = checkEyraCitationIds('Evidence [P1] and [F8].', [
    null, undefined, {}, { id: 1 }, { id: 'P1' },
  ]);
  assert.equal(result.valid, false);
  assert.deepEqual(result.invalidIds, ['P1', 'F8']);
  assert.deepEqual(result.citedSources, []);
  assert.equal(checkEyraCitationIds('[P1]', { id: 'P1' }).valid, false);
});

test('grouped references validate every full identifier and reject invented IDs', () => {
  const valid = checkEyraCitationIds('Compare [P1, P2; F1] with [P2].', sources);
  assert.equal(valid.valid,true);
  assert.deepEqual(valid.citedIds,['P1','P2','F1']);
  const invalid = checkEyraCitationIds('Compare [P1, P99].',sources);
  assert.equal(invalid.valid,false);
  assert.deepEqual(invalid.invalidIds,['P99']);
});
test('ambiguous ranges, partial groups and noncanonical identifiers are not guessed', () => {
  for (const text of ['[P1-P3]', '[P1, 2]', '[P01]', '[p1]', '[P1;]', '[P0]']) {
    assert.equal(checkEyraCitationIds(text,sources).valid,false,text);
  }
  assert.equal(checkEyraCitationIds(String.raw`\[P99\]`,sources).valid,true);
});
test('a citation must have a safe navigable URL and duplicates remain ambiguous before filtering', () => {
  for (const records of [[{id:'P1'}], [{id:'P1',url:'javascript:alert(1)'}], [sources[0],{id:'P1',url:'not a URL'}]]) {
    assert.equal(checkEyraCitationIds('[P1]',records).valid,false);
  }
  assert.equal(isSafeEyraSourceUrl({toString:()=>sources[0].url}),false);
  assert.equal(isSafeEyraSourceUrl('https://publisher.example/a\nb'),false);
});

test('spaced citation-like tokens cannot hide invalid references beside valid citations', () => {
  for (const token of ['P 99', 'F 1', 'r 3', 'I 2, P1']) {
    assert.equal(checkEyraCitationIds('[P1] [' + token + ']', sources).valid, false, token);
  }
  assert.equal(checkEyraCitationIds('[P1] [ordinary annotation]', sources).valid, true);
});

test('source links must be literal absolute HTTP(S) URLs without parser-repaired syntax', () => {
  for (const url of ['https:publisher.example/paper', 'https:/publisher.example/paper',
    'https:///publisher.example/paper', 'https://publisher.example/a\tb',
    'https://publisher.example/a\u00a0b']) {
    assert.equal(isSafeEyraSourceUrl(url), false, url);
    assert.equal(checkEyraCitationIds('[P1]', [{id: 'P1', url}]).valid, false);
  }
  assert.equal(isSafeEyraSourceUrl('http://publisher.example/paper'), true);
  assert.equal(isSafeEyraSourceUrl('https://publisher.example/a%20b'), true);
});

test('record IDs written without brackets are linked, other uses of the same text are not', async () => {
  const { bracketEyraCitations } = await import('../src/lib/eyra-citation-ids.mjs');
  const sources = ['P1', 'P3', 'P6'].map(id => ({ id, url: `https://example.org/${id}` }));
  const answer = bracketEyraCitations('| Use | Supported by P6 (survey) |\nFusion helps (P1, P3). Βλ. P1 και P3. Already [P1].', sources);
  assert.equal(answer, '| Use | Supported by [P6] (survey) |\nFusion helps [P1, P3]. Βλ. [P1, P3]. Already [P1].');
  assert.deepEqual(checkEyraCitationIds(answer, sources).citedIds.sort(), ['P1', 'P3', 'P6']);
  for (const text of ['the P1 receptor', 'cited by P53', 'from P1-type cells', '(P9)']) assert.equal(bracketEyraCitations(text, sources), text);
});

test('a citation opens its own record, and nothing else becomes a link', () => {
  assert.equal(linkEyraCitations('Seen [P1, P2].', sources), 'Seen [\\[P1\\]](<https://openalex.org/W100>) [\\[P2\\]](<https://openalex.org/W200>).');
  assert.equal(linkEyraCitations('Unknown [P9], linked [P1](https://openalex.org/W100), list [1].', sources), 'Unknown [P9], linked [P1](https://openalex.org/W100), list [1].');
  assert.equal(linkEyraCitations('Unsafe [P1]', [{ id: 'P1', url: 'javascript:alert(1)' }]), 'Unsafe [P1]');
});

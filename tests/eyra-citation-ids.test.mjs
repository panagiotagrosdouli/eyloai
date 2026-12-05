import assert from 'node:assert/strict';
import test from 'node:test';
import { checkEyraCitationIds, isSafeEyraSourceUrl } from '../src/lib/eyra-citation-ids.mjs';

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
  assert.deepEqual(result.invalidIds, ['F8']);
  assert.deepEqual(result.citedSources.map(source => source.id), ['P1']);
  assert.equal(checkEyraCitationIds('[P1]', { id: 'P1' }).valid, false);
});

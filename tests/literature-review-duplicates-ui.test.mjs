import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Literature Review shows source-linked duplicate candidates without automatic exclusion', () => {
  const source = readFileSync(new URL('../src/pages/LiteratureReview.jsx', import.meta.url), 'utf8');
  assert.match(source, /findLiteratureDuplicateCandidates\(papers\)/);
  assert.match(source, /aria-label="Possible duplicate publications"/);
  assert.match(source, /Inspect each record yourself; EYLO does not merge or exclude papers automatically/);
  assert.match(source, /Inspect source/);
});

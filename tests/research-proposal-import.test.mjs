import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/components/projects/ResearchProposalBuilder.jsx', import.meta.url), 'utf8');

test('research proposal text import resets the picker and reports read failures', () => {
  assert.match(source, /event\.target\.value = ''/);
  assert.match(source, /try \{ if \(file\.size > 30000\)/);
  assert.match(source, /setError\(failure\?\.message \|\| 'The call text file could not be read\.'/);
});

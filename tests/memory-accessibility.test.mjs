import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('Memory keeps private source boundaries and keyboard-accessible result links', () => {
  const tools = read('components/products/PersonalTools.jsx');
  assert.match(tools, /session\.user\.id !== user\?\.id/);
  assert.match(tools, /verifyMemorySourceRecords\(notes, session\.user\.id\)/);
  assert.match(tools, /verifyMemorySourceRecords\(projects, session\.user\.id\)/);
  assert.match(tools, /loadedOwnerId === user\?\.id/);
  assert.match(tools, /aria-label=\{row\.kind \+ ' source result'\}/);
  assert.match(tools, /focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/);
  assert.match(tools, /without sending them to an AI model/);
});

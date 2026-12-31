import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('Calendar exposes keyboard-visible focus for navigation and event actions', () => {
  const calendar = read('pages/Calendar.jsx');
  const focusRing = /focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/;
  assert.match(calendar, focusRing);
  assert.match(calendar, /aria-label="Previous month"/);
  assert.match(calendar, /aria-label="Next month"/);
  assert.match(calendar, /aria-label=\{`\$\{day\}, \$\{count\} events\$\{due \? `, \$\{due\} due` : ''\}`\}/);
  assert.match(calendar, /Save event/);
  assert.match(calendar, /Add next occurrence/);
  assert.match(calendar, /Delete/);
  assert.match(calendar, /Event could not be saved\. Your edits are still here\./);
});

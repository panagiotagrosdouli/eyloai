import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('Notes exposes keyboard-visible focus and preserves recovery messaging', () => {
  const notes = read('pages/Notes.jsx');
  const focusRing = /focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/;
  assert.match(notes, focusRing);
  assert.match(notes, /New note/);
  assert.match(notes, /Search notes/);
  assert.match(notes, /aria-pressed=\{!activeTag\}/);
  assert.match(notes, /aria-current=\{selected\?\.id === note\.id \? 'page' : undefined\}/);
  assert.match(notes, /aria-label="Note editor"/);
  assert.match(notes, /Your draft is still here/);
  assert.match(notes, /Auto-save is paused/);
});

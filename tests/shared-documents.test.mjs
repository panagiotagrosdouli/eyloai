import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHARED_COPY } from '../src/lib/shared-copy.mjs';
import { mergeText, moveCursor } from '../src/lib/text-merge.mjs';

test('edits in different places are combined', () => {
  const base = 'title\n\nfirst\n\nsecond\n\nthird';
  assert.deepEqual(mergeText(base, base.replace('first', 'first, longer'), base.replace('third', 'third\nfourth')), { text: 'title\n\nfirst, longer\n\nsecond\n\nthird\nfourth', conflicts: 0 });
  assert.equal(mergeText(base, base, 'new').text, 'new');
  assert.equal(mergeText(base, 'new', base).text, 'new');
});

test('when both change one passage, both versions survive', () => {
  const merged = mergeText('a\nold\nz', 'a\nmine\nz', 'a\ntheirs\nz');
  assert.deepEqual(merged, { text: 'a\nmine\ntheirs\nz', conflicts: 1 });
  assert.deepEqual(mergeText('a\nold\nz', 'a\nz', 'a\nedited\nz'), { text: 'a\nedited\nz', conflicts: 1 }, 'an edit wins over a deletion');
  assert.deepEqual(mergeText('a\nz', 'a\nx\nz', 'a\ny\nz'), { text: 'a\nx\ny\nz', conflicts: 0 }, 'two additions need no warning');
  assert.deepEqual(mergeText('a\nold', 'a\nsame', 'a\nsame'), { text: 'a\nsame', conflicts: 0 });
});

test('across random edits no newly written line is ever lost', () => {
  let seed = 7;
  const random = limit => { seed = (seed * 48271) % 2147483647; return seed % limit; };
  for (let round = 0; round < 400; round += 1) {
    const base = Array.from({ length: 2 + random(14) }, (_, index) => random(4) ? `line ${index}` : '');
    const edit = who => base.flatMap((line, index) => { const choice = random(7); return choice === 0 ? [] : choice === 1 ? [`${who} changed ${round}.${index}`] : choice === 2 ? [line, `${who} added ${round}.${index}`] : [line]; });
    const mine = edit('A'), theirs = edit('B');
    const lines = mergeText(base.join('\n'), mine.join('\n'), theirs.join('\n')).text.split('\n');
    for (const line of [...mine, ...theirs].filter(item => /^[AB] /.test(item))) assert.equal(lines.filter(item => item === line).length, 1, `${round}: ${line}`);
    for (const line of base.filter(item => item && mine.includes(item) && theirs.includes(item))) assert.ok(lines.includes(line), `${round}: kept ${line}`);
  }
});

test('the cursor stays with the word it was in', () => {
  assert.equal(moveCursor('hello world', 'big hello world', 8), 12);
  assert.equal(moveCursor('hello world', 'hello world, again', 3), 3);
});

test('both languages have the same text', () => {
  const shape = value => Object.entries(value).map(([key, item]) => typeof item === 'object' ? `${key}(${shape(item)})` : `${key}:${(item.match(/\{\w+\}/g) || []).sort().join()}`).sort().join('|');
  assert.equal(shape(SHARED_COPY.el), shape(SHARED_COPY.en));
});

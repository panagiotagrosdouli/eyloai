import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMarkdownSelection } from '../src/lib/document-markdown.mjs';
test('formatting wraps selected text and retains selection', () => {
  assert.deepEqual(formatMarkdownSelection('a word b', 2, 6, 'bold'), {body:'a **word** b',start:4,end:8});
  assert.deepEqual(formatMarkdownSelection('abc', 0, 3, 'italic'), {body:'*abc*',start:1,end:4});
});
test('empty selection inserts editable placeholder and preserves surrounding text', () => {
  assert.deepEqual(formatMarkdownSelection('ab', 1, 1, 'code'), {body:'a`code`b',start:2,end:6});
});
test('invalid range, format and oversized document fail without edits', () => {
  assert.equal(formatMarkdownSelection('abc', -1, 2, 'bold'), null);
  assert.equal(formatMarkdownSelection('abc', 0, 3, 'constructor'), null);
  assert.equal(formatMarkdownSelection('abc', 0, 3, 'bold', 5), null);
});

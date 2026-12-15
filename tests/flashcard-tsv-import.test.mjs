import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFlashcardTsv } from '../src/lib/flashcard-tsv-import.mjs';

test('TSV import preserves ordered Unicode content and accepts CRLF and final newline', () => {
  assert.deepEqual(parseFlashcardTsv('  Τι είναι DNA;\t Δεοξυριβονουκλεϊκό οξύ \r\nα\tβ\r\n'), [
    { front: 'Τι είναι DNA;', back: 'Δεοξυριβονουκλεϊκό οξύ' }, { front: 'α', back: 'β' },
  ]);
  assert.deepEqual(parseFlashcardTsv('a\tb\na\tb'), [{front:'a',back:'b'},{front:'a',back:'b'}]);
});
test('malformed rows fail the whole import instead of skipping or guessing', () => {
  for (const value of ['', null, {}, 'a,b', 'a\t', '\tb', 'a\tb\tc', 'a\tb\n\nc\td', 'a\tb\n\n', 'a\tb\rc']) assert.throws(() => parseFlashcardTsv(value));
  assert.throws(() => parseFlashcardTsv('a\tb\ninvalid'), /Row 2/);
});
test('enforces row, field and total input limits', () => {
  assert.equal(parseFlashcardTsv(Array(500).fill('a\tb').join('\n')).length,500);
  assert.throws(() => parseFlashcardTsv(Array(501).fill('a\tb').join('\n')), /500/);
  assert.equal(parseFlashcardTsv('a'.repeat(2000)+'\t'+'b'.repeat(5000))[0].back.length,5000);
  assert.throws(() => parseFlashcardTsv('a'.repeat(2001)+'\tb'), /Row 1/);
  assert.throws(() => parseFlashcardTsv('a\t'+'b'.repeat(5001)), /Row 1/);
  assert.throws(() => parseFlashcardTsv('x'.repeat(1000001)), /1,000,000/);
});
test('import never interprets card text as ownership, markup or scheduling data', () => {
  const result=parseFlashcardTsv('<script>alert(1)</script>\t{"user_id":"other","interval":100}');
  assert.deepEqual(result,[{front:'<script>alert(1)</script>',back:'{"user_id":"other","interval":100}'}]);
  assert.deepEqual(Object.keys(result[0]),['front','back']);
});

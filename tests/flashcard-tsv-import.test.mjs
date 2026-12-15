import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFlashcardTsv, exportFlashcardTsv } from '../src/lib/flashcard-tsv-import.mjs';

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

test('export round trips exact Unicode card text and never transfers scheduling or owner metadata', () => {
  const cards=[{front:'Τι είναι DNA;',back:'Δεοξυριβονουκλεϊκό οξύ',id:'secret-card',user_id:'secret-owner',interval:99,due_date:'2027-01-01'},{front:'α',back:'β'}];
  const text=exportFlashcardTsv(cards);
  assert.equal(text,'Τι είναι DNA;\tΔεοξυριβονουκλεϊκό οξύ\nα\tβ');
  assert.deepEqual(parseFlashcardTsv(text),cards.map(({front,back})=>({front,back})));
  assert.doesNotMatch(text,/secret|2027-01-01/);
});
test('export rejects unrepresentable or formula-like text and over-limit decks without partial output',()=>{
  for(const front of ['', ' x','x ','a\tb','a\nb','a\rb','a\u0000b','=1+1','+1','-1','@SUM(A1)','＝1']) assert.throws(()=>exportFlashcardTsv([{front,back:'answer'}]));
  for(const cards of [null,[],[null],[{front:1,back:'x'}],Array(501).fill({front:'a',back:'b'}),Array(500).fill({front:'a'.repeat(2000),back:'b'.repeat(5000)}),[{front:'x'.repeat(2001),back:'b'}]])assert.throws(()=>exportFlashcardTsv(cards));
  assert.equal(parseFlashcardTsv(exportFlashcardTsv(Array(500).fill({front:'a',back:'b'}))).length,500);
});

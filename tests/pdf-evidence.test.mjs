import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EXTRACTION_FIELDS, PDF_LIMITS, answerPrompt, buildPassages, comparisonCsv, extractionPassages, extractionPrompt, locateQuote, matchable, needsSearchTerms, pageRanges, selectPassages, verifyExtraction, verifyPoints,
} from '../src/lib/pdf-evidence.mjs';
import { PDF_COPY } from '../src/lib/pdf-copy.mjs';

const pages = [
  { page: 1, text: 'We examined whether sleep quality predicts memory in older adults living at home.' },
  { page: 2, text: 'A total of 412 adults took part. Memory scores were signif-\nicantly lower after poor sleep (d = −0.45, p < 0.05).' },
  { page: 3, text: 'The sample was recruited in one city, so the results' },
  { page: 4, text: 'may not apply to other populations or settings.' },
];
const stated = (quote, page, text = 'A point') => ({ text, basis: 'stated', quote, page });

test('a quotation is confirmed through line breaks, hyphenation and typographic signs', () => {
  const [point] = verifyPoints([stated('Memory scores were significantly lower after poor sleep (d = -0.45, p < 0.05).', 2)], pages);
  assert.deepEqual([point.status, point.page], ['confirmed', 2]);
});

test('changed numbers, signs and comparisons are not the same quotation', () => {
  for (const quote of [
    'Memory scores were significantly lower after poor sleep (d = 0.45, p < 0.05).',
    'Memory scores were significantly lower after poor sleep (d = -0.45, p > 0.05).',
    'Memory scores were significantly lower after poor sleep (d = -4.5, p < 0.05).',
    'Memory scores were significantly higher after poor sleep', 'A total of 421 adults took part.',
  ]) {
    const [point] = verifyPoints([stated(quote, 2)], pages);
    assert.equal(point.status, 'unconfirmed', quote);
    assert.deepEqual([point.page, point.quote], [0, '']);
  }
});

test('a wrong page number is corrected to the page that holds the quotation', () => {
  const [point] = verifyPoints([stated('whether sleep quality predicts memory in older adults', 7)], pages);
  assert.deepEqual([point.page, point.correctedFrom], [1, 7]);
});

test('a sentence that runs over a page break is found on the page where it starts', () => {
  assert.equal(locateQuote('so the results may not apply to other populations', pages, 4), 3);
  assert.equal(locateQuote('Sleep.', pages, 1), 0, 'a fragment proves nothing');
});

test('inference and hypothesis are never shown as stated by the document', () => {
  const points = verifyPoints([
    { text: 'I', basis: 'inference', page: 2, quote: 'A total of 412 adults took part.' },
    { text: 'I', basis: 'inference', page: 2, quote: 'This sentence is not in the document at all.' },
    { text: 'H', basis: 'hypothesis', page: 2, quote: 'A total of 412 adults took part.' },
    { text: 'X', basis: 'certain', page: 9, quote: 'This sentence is not in the document at all.' },
  ], pages);
  assert.deepEqual(points.map(item => item.status), ['inference', 'inference', 'hypothesis', 'unconfirmed']);
  assert.deepEqual(points.map(item => item.page), [2, 0, 2, 0]);
});

test('a figure missing from its own quotation is pointed out', () => {
  const [wrong] = verifyPoints([stated('A total of 412 adults took part.', 2, 'The study had 421 adults.')], pages);
  assert.deepEqual([wrong.status, wrong.stray], ['confirmed', ['421']]);
  const [right] = verifyPoints([stated('A total of 412 adults took part.', 2, 'The study had 412 adults.')], pages);
  assert.equal(right.stray, undefined);
});

test('search finds the passage that answers, in reading order and within budget', () => {
  const long = Array.from({ length: 120 }, (_, index) => ({ page: index + 1, text: index === 76 ? 'Participants were recruited from four hospitals between 2019 and 2021, 318 patients in total.' : `Background discussion number ${index} about unrelated theoretical matters. `.repeat(10) }));
  const passages = buildPassages(long);
  const chosen = selectPassages(passages, 'How many patients were recruited?', 4000);
  assert.ok(chosen.some(item => item.page === 77));
  assert.ok(chosen.reduce((sum, item) => sum + item.text.length, 0) <= 4000);
  assert.deepEqual(chosen.map(item => item.page), [...chosen.map(item => item.page)].sort((a, b) => a - b));
  assert.deepEqual(selectPassages(passages, 'zebra telescope', 4000), []);
  assert.ok(extractionPassages(passages).some(item => item.page === 77), 'extraction reaches the sample in the middle of a long document');
});

test('prompts stay inside the server limit even for a full context', () => {
  const passages = selectPassages(buildPassages(Array.from({ length: 200 }, (_, index) => ({ page: index + 1, text: 'results showed an effect of treatment. '.repeat(40) }))), 'effect of treatment results', PDF_LIMITS.context - 1000);
  assert.ok(answerPrompt({ question: 'q'.repeat(1000), title: 't'.repeat(900), passages }).length <= 24_000);
  assert.ok(extractionPrompt({ title: 't'.repeat(900), passages: extractionPassages(buildPassages(Array.from({ length: 200 }, (_, index) => ({ page: index + 1, text: 'results showed an effect of treatment. '.repeat(40) })))) }).length <= 24_000);
});

test('a Greek question about an English paper asks for search words first', () => {
  const passages = buildPassages(pages);
  assert.equal(needsSearchTerms('Πόσα άτομα συμμετείχαν;', passages), true);
  assert.equal(needsSearchTerms('How many took part?', passages), false);
  assert.equal(matchable('Τα ευρήματα ΉΤΑΝ σαφείς'), matchable('τα  ευρηματα ηταν σαφεισ'));
});

test('extraction keeps every field and the exports neutralise formulas', () => {
  const extraction = verifyExtraction({ sample: [stated('A total of 412 adults took part.', 2, '412 adults')], findings: 'not a list' }, pages);
  assert.deepEqual(Object.keys(extraction), [...EXTRACTION_FIELDS]);
  assert.equal(extraction.sample[0].status, 'confirmed');
  const csv = comparisonCsv([{ title: '=HYPERLINK("x")', extraction }], { document: 'Document', ...PDF_COPY.en.fields });
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  assert.match(csv, /412 adults \[quoted, p\. 2\]/);
  assert.equal(pageRanges([3, 1, 2, 7, 7]), '1–3, 7');
});

test('the reader has the same text in both languages', () => {
  const shape = value => Object.entries(value).map(([key, item]) => typeof item === 'object' ? `${key}(${shape(item)})` : `${key}:${(item.match(/\{\w+\}/g) || []).sort().join()}`).sort().join('|');
  assert.equal(shape(PDF_COPY.el), shape(PDF_COPY.en));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createLiteratureReviewPdf } from '../src/lib/literature-review-pdf.mjs';

async function fontBuffer(file) {
  const bytes = await readFile(new URL(`../node_modules/pdfjs-dist/standard_fonts/${file}`, import.meta.url));
  return Uint8Array.from(bytes).buffer;
}

async function makePdf({ sections = [], bibliography = [], question = 'Πώς επηρεάζει η έκθεση το αποτέλεσμα;', searchScope = 'MEDLINE, 2020–2026' } = {}) {
  const [regularFont, boldFont] = await Promise.all([
    fontBuffer('LiberationSans-Regular.ttf'), fontBuffer('LiberationSans-Bold.ttf'),
  ]);
  return createLiteratureReviewPdf({ question, searchScope, sections, bibliography }, { regularFont, boldFont });
}

test('literature review PDF is valid, preserves Greek and includes source traceability', async () => {
  const blob = await makePdf({
    sections: [{ section_id: 'background', claims: [{ heading: 'Μελέτες', text: 'Evidence remains uncertain.', source_ids: ['paper-1', 'missing'] }] }],
    bibliography: [{ id: 'paper-1', authors: 'Α. Παπαδόπουλος', year: '2025', title: 'Evidence & methods', source: 'Journal of Tests', doi: '10.1234/example', url: 'https://doi.org/10.1234/example' }],
  });
  const task = getDocument({ data: new Uint8Array(await blob.arrayBuffer()), disableFontFace: true, useSystemFonts: false });
  const pdf = await task.promise;
  const text = (await Promise.all(Array.from({ length: pdf.numPages }, async (_, index) => {
    const page = await pdf.getPage(index + 1);
    const content = await page.getTextContent();
    return content.items.map(item => item.str).join(' ');
  }))).join('\n');

  assert.ok(blob.size > 5_000);
  assert.equal(pdf.numPages, 1);
  assert.match(text, /Πώς επηρεάζει/);
  assert.match(text, /Α\. Παπαδόπουλος/);
  assert.match(text, /Evidence remains uncertain/);
  assert.match(text, /10\.1234\/example/);
  assert.match(text, /not a systematic review/i);
  assert.doesNotMatch(text, /missing/);
  await task.destroy();
});

test('literature review PDF paginates long drafts, bounds content and drops unsafe links', async () => {
  const blob = await makePdf({
    question: 'Q'.repeat(2_000),
    sections: [{ section_id: 'conclusions', claims: [{ text: 'Conclusion '.repeat(1_500), source_ids: ['paper-1'] }] }],
    bibliography: [{ id: 'paper-1', authors: 'Author', year: '2024', title: 'Study', source: 'Journal', url: 'javascript:alert(1)', doi: 'invalid DOI' }],
  });
  const task = getDocument({ data: new Uint8Array(await blob.arrayBuffer()), disableFontFace: true, useSystemFonts: false });
  const pdf = await task.promise;
  const pages = await Promise.all(Array.from({ length: pdf.numPages }, async (_, index) => {
    const page = await pdf.getPage(index + 1);
    const content = await page.getTextContent();
    return content.items.map(item => item.str).join(' ');
  }));
  const text = pages.join('\n');

  assert.ok(pdf.numPages > 1);
  assert.ok(pdf.numPages < 15);
  assert.ok(blob.size < 1_000_000);
  assert.match(text, /Q{1,1200}/);
  assert.doesNotMatch(text, /Q{1201}/);
  assert.doesNotMatch(text, /javascript:|invalid DOI/i);
  assert.ok(pages.every((page, index) => page.includes(`${index + 1}/${pdf.numPages}`)));
  await task.destroy();
});

test('literature review PDF fails closed when Unicode fonts are unavailable', async () => {
  await assert.rejects(
    createLiteratureReviewPdf({ question: 'Question', sections: [], bibliography: [] }),
    /Unicode fonts are required/,
  );
});

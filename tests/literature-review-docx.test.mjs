import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { createLiteratureReviewDocx } from '../src/lib/literature-review-docx.mjs';

test('literature review workspace exposes real DOCX and PDF exporters with pending states', async () => {
  const component = await readFile(new URL('../src/components/projects/LiteratureReviewBuilder.jsx', import.meta.url), 'utf8');
  assert.match(component, /createLiteratureReviewDocx/);
  assert.match(component, /onClick=\{exportDocx\}/);
  assert.match(component, /Export DOCX/);
  assert.match(component, /createLiteratureReviewPdf/);
  assert.match(component, /onClick=\{exportPdf\}/);
  assert.match(component, /Export PDF/);
  assert.match(component, /The DOCX export could not be created/);
  assert.match(component, /The PDF export could not be created/);
});

test('literature review DOCX is a valid Office package with Greek text, review limits and source bibliography', async () => {
  const blob = await createLiteratureReviewDocx({
    question: 'Πώς επηρεάζει η έκθεση το αποτέλεσμα;',
    searchScope: 'MEDLINE, 2020–2026',
    sections: [{
      section_id: 'background',
      claims: [{ heading: 'Study overview', text: 'Evidence remains uncertain.', source_ids: ['paper-1', 'unknown'] }],
    }],
    bibliography: [{
      id: 'paper-1', authors: 'Α. Παπαδόπουλος', year: '2025', title: 'Evidence & methods',
      source: 'Journal of Tests', doi: '10.1234/example', url: 'https://doi.org/10.1234/example',
    }],
  });
  const archive = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const xml = new TextDecoder().decode(archive['word/document.xml']);

  assert.ok(archive['[Content_Types].xml']);
  assert.match(xml, /Πώς επηρεάζει/);
  assert.match(xml, /Evidence remains uncertain/);
  assert.match(xml, /10\.1234\/example/);
  assert.match(xml, /not a systematic review/i);
  assert.doesNotMatch(xml, /<script>/i);
  assert.doesNotMatch(xml, /unknown/);
});

test('literature review DOCX bounds long edited content and omits unsafe source links', async () => {
  const blob = await createLiteratureReviewDocx({
    question: 'Q'.repeat(2_000),
    searchScope: 'Scope',
    sections: [{ section_id: 'conclusions', claims: [{ text: 'Conclusion', source_ids: ['paper-1'] }] }],
    bibliography: [{ id: 'paper-1', authors: 'Author', year: '2024', title: 'Study', source: 'Journal', url: 'javascript:alert(1)', doi: 'bad doi' }],
  });
  const archive = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const xml = new TextDecoder().decode(archive['word/document.xml']);

  assert.ok(xml.length < 100_000);
  assert.doesNotMatch(xml, /javascript:|bad doi/i);
  assert.ok(xml.includes('Q'.repeat(1_200)));
  assert.ok(!xml.includes('Q'.repeat(1_201)));
});

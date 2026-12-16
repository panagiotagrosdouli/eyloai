import { jsPDF } from 'jspdf';
import { normalizeDoi } from './citation-verification.mjs';
import { safeResearchSourceUrl } from './research-source-url.mjs';
import { LITERATURE_REVIEW_SECTIONS } from './literature-review-builder.mjs';

const PAGE = { width: 595.28, height: 841.89, margin: 48, lineHeight: 15 };

function boundedText(value, limit = 12_000) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').trim().slice(0, limit);
}

function sourceReference(source) {
  const author = boundedText(source.authors, 600) || 'Authors unavailable';
  const year = boundedText(source.year, 16) || 'Year unavailable';
  const title = boundedText(source.title, 1_000) || 'Title unavailable';
  const publication = boundedText(source.source, 300) || 'Source unavailable';
  const doi = normalizeDoi(source.doi);
  const url = safeResearchSourceUrl(source);
  return `${author} (${year}). ${title}. ${publication}.${doi ? ` DOI: ${doi}.` : ''}${url ? ` ${url}` : ''}`;
}

function fontBase64(bytes) {
  let result = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    result += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(result);
}

/**
 * @param {any} review
 * @param {{ regularFont?: ArrayBuffer, boldFont?: ArrayBuffer }} [fonts]
 */
export async function createLiteratureReviewPdf(review, fonts = {}) {
  const { question, searchScope, sections, bibliography } = review ?? {};
  const { regularFont, boldFont } = fonts;
  if (!(regularFont instanceof ArrayBuffer) || !(boldFont instanceof ArrayBuffer)) {
    throw new Error('Unicode fonts are required to preserve Greek and other non-Latin text in PDF exports.');
  }

  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true, putOnlyUsedFonts: true });
  pdf.addFileToVFS('LiberationSans-Regular.ttf', fontBase64(new Uint8Array(regularFont)));
  pdf.addFont('LiberationSans-Regular.ttf', 'LiberationSans', 'normal');
  pdf.addFileToVFS('LiberationSans-Bold.ttf', fontBase64(new Uint8Array(boldFont)));
  pdf.addFont('LiberationSans-Bold.ttf', 'LiberationSans', 'bold');

  let page = 1;
  let y = PAGE.margin;
  const sourceById = new Map((Array.isArray(bibliography) ? bibliography : [])
    .slice(0, 200)
    .filter(source => source && source.id != null)
    .map(source => [String(source.id), source]));
  const sectionById = new Map((Array.isArray(sections) ? sections : [])
    .filter(section => section && typeof section.section_id === 'string')
    .map(section => [section.section_id, section]));

  const ensureSpace = height => {
    if (y + height <= PAGE.height - PAGE.margin) return;
    pdf.addPage(); page += 1; y = PAGE.margin;
  };
  const write = (value, { heading = false, italic = false, indent = 0, before = 0, after = 7, max = 12_000 } = {}) => {
    const text = boundedText(value, max);
    if (!text) return;
    pdf.setFont('LiberationSans', heading ? 'bold' : 'normal');
    pdf.setFontSize(heading ? 13 : 10);
    pdf.setTextColor(heading ? 24 : 42, heading ? 68 : 52, heading ? 105 : 65);
    if (italic) pdf.setTextColor(85, 85, 85);
    if (before) { ensureSpace(before); y += before; }
    const width = PAGE.width - PAGE.margin * 2 - indent;
    const lines = pdf.splitTextToSize(text, width);
    const lineHeight = heading ? 18 : PAGE.lineHeight;
    for (const line of lines) {
      ensureSpace(lineHeight);
      pdf.text(line, PAGE.margin + indent, y, { baseline: 'top' });
      y += lineHeight;
    }
    y += after;
  };

  write('Literature review draft', { heading: true, max: 180, after: 2 });
  write('Preliminary narrative synthesis · Researcher review required', { italic: true, after: 16, max: 300 });
  write('Research question', { heading: true, before: 4, max: 120 });
  write(boundedText(question, 1_200) || 'Not specified', { max: 1_200 });
  write('Researcher-defined search scope', { heading: true, before: 4, max: 160 });
  write(boundedText(searchScope, 2_400) || 'Not specified by the researcher', { max: 2_400 });
  write('This is not a systematic review or independent peer review. Verify claims against the original publications. Abstract-only sources cannot support details beyond their available metadata and abstracts.', { italic: true, before: 4, after: 12, max: 800 });

  for (const definition of LITERATURE_REVIEW_SECTIONS) {
    write(definition.label, { heading: true, before: 7, max: 200 });
    const claims = sectionById.get(definition.id)?.claims;
    const safeClaims = Array.isArray(claims) ? claims.slice(0, 100) : [];
    if (!safeClaims.length) {
      write('No source-supported draft content for this section.', { italic: true, indent: 8, max: 180 });
      continue;
    }
    for (const claim of safeClaims) {
      if (claim?.heading) write(claim.heading, { heading: true, indent: 8, max: 500, after: 4 });
      write(claim?.text, { indent: 8, after: 4 });
      const references = [...new Set(Array.isArray(claim?.source_ids) ? claim.source_ids.map(String) : [])]
        .map(id => sourceById.get(id)).filter(Boolean).slice(0, 30);
      if (references.length) write(`Sources: ${references.map(source => `${boundedText(source.authors, 300)} (${boundedText(source.year, 16)})`).join('; ')}`, { italic: true, indent: 8, max: 3_000, after: 10 });
    }
  }

  write('Bibliography', { heading: true, before: 12, max: 160 });
  const references = [...sourceById.values()];
  if (!references.length) write('No bibliography records are available.', { max: 180 });
  for (const source of references) write(`• ${sourceReference(source)}`, { indent: 8, max: 2_500, after: 9 });

  for (let index = 1; index <= page; index += 1) {
    pdf.setPage(index);
    pdf.setFont('LiberationSans', 'normal'); pdf.setFontSize(8); pdf.setTextColor(100);
    pdf.text(`DRAFT · Verify claims and references · ${index}/${page}`, PAGE.width / 2, PAGE.height - 28, { align: 'center' });
  }
  pdf.setProperties({ title: `Literature review draft — ${boundedText(question, 180) || 'Research question'}`, subject: 'Researcher-reviewed preliminary narrative literature review', author: 'EYLO Research Workspace', keywords: 'literature review, evidence synthesis, draft' });
  return pdf.output('blob');
}

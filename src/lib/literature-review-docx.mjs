import {
  AlignmentType, Document, Footer, HeadingLevel, Packer, Paragraph, TextRun,
} from 'docx';
import { normalizeDoi } from './citation-verification.mjs';
import { safeResearchSourceUrl } from './research-source-url.mjs';
import { LITERATURE_REVIEW_SECTIONS } from './literature-review-builder.mjs';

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

export async function createLiteratureReviewDocx({ question, searchScope, sections, bibliography }) {
  const sourceById = new Map((Array.isArray(bibliography) ? bibliography : [])
    .slice(0, 200)
    .filter(source => source && source.id != null)
    .map(source => [String(source.id), source]));
  const sectionById = new Map((Array.isArray(sections) ? sections : [])
    .filter(section => section && typeof section.section_id === 'string')
    .map(section => [section.section_id, section]));

  const children = [
    new Paragraph({ text: 'Literature review draft', heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER }),
    new Paragraph({ children: [new TextRun({ text: 'Preliminary narrative synthesis · Researcher review required', bold: true })], alignment: AlignmentType.CENTER }),
    new Paragraph({ text: 'Research question', heading: HeadingLevel.HEADING_1 }),
    new Paragraph({ text: boundedText(question, 1_200) || 'Not specified' }),
    new Paragraph({ text: 'Researcher-defined search scope', heading: HeadingLevel.HEADING_1 }),
    new Paragraph({ text: boundedText(searchScope, 2_400) || 'Not specified by the researcher' }),
    new Paragraph({ children: [new TextRun({ text: 'This is not a systematic review or independent peer review. Verify claims against the original publications. Abstract-only sources cannot support details beyond their available metadata and abstracts.', italics: true })] }),
  ];

  for (const definition of LITERATURE_REVIEW_SECTIONS) {
    children.push(new Paragraph({ text: definition.label, heading: HeadingLevel.HEADING_1 }));
    const claims = sectionById.get(definition.id)?.claims;
    const safeClaims = Array.isArray(claims) ? claims.slice(0, 100) : [];
    if (!safeClaims.length) {
      children.push(new Paragraph({ text: 'No source-supported draft content for this section.' }));
      continue;
    }
    for (const claim of safeClaims) {
      if (claim?.heading && boundedText(claim.heading, 500)) {
        children.push(new Paragraph({ text: boundedText(claim.heading, 500), heading: HeadingLevel.HEADING_2 }));
      }
      const text = boundedText(claim?.text);
      if (text) children.push(new Paragraph({ text }));
      const references = [...new Set(Array.isArray(claim?.source_ids) ? claim.source_ids.map(String) : [])]
        .map(id => sourceById.get(id)).filter(Boolean).slice(0, 30);
      if (references.length) children.push(new Paragraph({
        children: [new TextRun({ text: `Sources: ${references.map(source => `${boundedText(source.authors, 300)} (${boundedText(source.year, 16)})`).join('; ')}`, italics: true })],
      }));
    }
  }

  children.push(new Paragraph({ text: 'Bibliography', heading: HeadingLevel.HEADING_1 }));
  const references = [...sourceById.values()];
  if (!references.length) children.push(new Paragraph({ text: 'No bibliography records are available.' }));
  for (const source of references) children.push(new Paragraph({ text: sourceReference(source), bullet: { level: 0 } }));

  const document = new Document({
    creator: 'EYLO Research Workspace',
    title: `Literature review draft — ${boundedText(question, 180) || 'Research question'}`,
    subject: 'Researcher-reviewed preliminary narrative literature review',
    keywords: 'literature review, evidence synthesis, draft',
    sections: [{
      properties: {},
      footers: { default: new Footer({ children: [new Paragraph({ text: 'DRAFT · Verify claims and references', alignment: AlignmentType.CENTER })] }) },
      children,
    }],
    styles: { default: { document: { run: { font: 'Aptos', size: 22 }, paragraph: { spacing: { after: 160 } } } } },
  });
  return Packer.toBlob(document);
}

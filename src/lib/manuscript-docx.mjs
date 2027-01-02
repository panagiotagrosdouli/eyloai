import { AlignmentType, BorderStyle, Document, ExternalHyperlink, Footer, HeadingLevel, LevelFormat, Packer, PageNumber, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';

import { INLINE, cleanText as clean, manuscriptBlocks } from './manuscript-blocks.mjs';

const FONT = 'Times New Roman';
const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];

function runs(value, base = {}) {
  return clean(value).split(INLINE).filter(Boolean).map(part => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return new TextRun({ ...base, text: part.slice(2, -2), bold: true });
    if (/^\*[^*]+\*$/.test(part)) return new TextRun({ ...base, text: part.slice(1, -1), italics: true });
    if (/^`[^`]+`$/.test(part)) return new TextRun({ ...base, text: part.slice(1, -1), font: 'Courier New' });
    if (/^\^[^^]+\^$/.test(part)) return new TextRun({ ...base, text: part.slice(1, -1), superScript: true });
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    const bare = !link && /^https?:\/\//.test(part) ? part.replace(/[.,;:)]+$/, '') : '';
    if (link || bare) {
      const shown = link ? link[1] : bare;
      const anchor = new ExternalHyperlink({ link: link ? link[2] : bare, children: [new TextRun({ ...base, text: shown, style: 'Hyperlink' })] });
      return bare && bare.length < part.length ? [anchor, new TextRun({ ...base, text: part.slice(bare.length) })] : anchor;
    }
    return new TextRun({ ...base, text: part });
  }).flat();
}

function table(rows) {
  const width = Math.max(...rows.map(row => row.length));
  const rule = { style: BorderStyle.SINGLE, size: 4, color: '808080' };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: rows.map((row, index) => new TableRow({
      tableHeader: index === 0,
      children: Array.from({ length: width }, (_, column) => new TableCell({
        borders: { top: rule, bottom: rule, left: rule, right: rule },
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
        children: [new Paragraph({ children: runs(row[column] || '', index === 0 ? { bold: true } : {}) })],
      })),
    })),
  });
}

const blocks = markdown => manuscriptBlocks(markdown).flatMap(block => {
  switch (block.type) {
    case 'title': return [new Paragraph({ children: runs(block.text), heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER })];
    case 'heading': return [new Paragraph({ children: runs(block.text), heading: HEADINGS[block.level - 1], keepNext: true })];
    case 'bullets': return block.items.map(item => new Paragraph({ children: runs(item), bullet: { level: 0 }, spacing: { after: 80, line: 320 } }));
    case 'numbers': return block.items.map(item => new Paragraph({ children: runs(item), numbering: { reference: 'ordered', level: 0, instance: block.instance }, spacing: { after: 80, line: 320 } }));
    case 'quote': return [new Paragraph({ children: runs(block.text), indent: { left: 720, right: 720 }, spacing: { after: 160, line: 320 } })];
    case 'code': return block.lines.map(line => new Paragraph({ children: [new TextRun({ text: line, font: 'Courier New', size: 20 })] }));
    case 'table': return [table(block.rows), new Paragraph({ text: '' })];
    default: return [new Paragraph({ children: runs(block.text), spacing: { after: 160, line: 360 } })];
  }
});

/** Word file for a compiled manuscript: headings, citations and a hanging-indent reference list. */
export async function createManuscriptDocx(compiled) {
  const references = compiled.references.length ? [
    new Paragraph({ text: compiled.heading, heading: HeadingLevel.HEADING_1, pageBreakBefore: true }),
    ...compiled.references.map(reference => new Paragraph({
      children: runs(`${reference.number === null ? '' : compiled.style === 'ieee' ? `[${reference.number}] ` : `${reference.number}. `}${reference.text}`),
      indent: { left: 720, hanging: 720 }, spacing: { after: 160, line: 320 },
    })),
  ] : [];
  const headingStyle = (size, options = {}) => ({ run: { font: FONT, size, bold: true, color: '000000' }, paragraph: { spacing: { before: 280, after: 140 } }, ...options });
  const document = new Document({
    styles: {
      default: {
        document: { run: { font: FONT, size: 24 } },
        title: { run: { font: FONT, size: 34, bold: true, color: '000000' }, paragraph: { spacing: { after: 320 } } },
        heading1: headingStyle(28), heading2: headingStyle(26), heading3: headingStyle(24), heading4: headingStyle(24),
      },
    },
    numbering: { config: [{ reference: 'ordered', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.START, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] }] },
    sections: [{
      properties: { page: { margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT] })] })] }) },
      children: [...blocks(compiled.text), ...references],
    }],
  });
  return Packer.toBlob(document);
}

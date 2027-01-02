import { AlignmentType, BorderStyle, Document, ExternalHyperlink, Footer, HeadingLevel, LevelFormat, Packer, PageNumber, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';

const FONT = 'Times New Roman';
const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];
const clean = value => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
const INLINE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>]+)/g;

function runs(value, base = {}) {
  return clean(value).split(INLINE).filter(Boolean).map(part => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return new TextRun({ ...base, text: part.slice(2, -2), bold: true });
    if (/^\*[^*]+\*$/.test(part)) return new TextRun({ ...base, text: part.slice(1, -1), italics: true });
    if (/^`[^`]+`$/.test(part)) return new TextRun({ ...base, text: part.slice(1, -1), font: 'Courier New' });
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

const cells = line => line.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());

function table(lines) {
  const rows = [cells(lines[0]), ...lines.slice(2).map(cells)];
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

function blocks(markdown) {
  const output = [], lines = clean(markdown).split(/\r?\n/);
  let paragraph = [], titled = false, listInstance = 0, inNumbered = false;
  const flush = () => {
    if (paragraph.length) output.push(new Paragraph({ children: runs(paragraph.join(' ')), spacing: { after: 160, line: 360 } }));
    paragraph = [];
  };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    const bullet = line.match(/^\s*[-*+]\s+(.+)$/), numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (!numbered && line.trim()) inNumbered = false;
    if (/^```/.test(line)) {
      flush();
      for (index += 1; index < lines.length && !/^```/.test(lines[index]); index += 1) {
        output.push(new Paragraph({ children: [new TextRun({ text: lines[index], font: 'Courier New', size: 20 })] }));
      }
    } else if (!line.trim()) flush();
    else if (heading) {
      flush();
      const title = heading[1].length === 1 && !titled;
      titled ||= title;
      output.push(new Paragraph({ children: runs(heading[2]), ...(title
        ? { heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER }
        : { heading: HEADINGS[Math.max(0, heading[1].length - 2)], keepNext: true }) }));
    } else if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[index + 1] || '')) {
      flush();
      const rows = [];
      while (index < lines.length && /^\s*\|.*\|\s*$/.test(lines[index])) rows.push(lines[index++]);
      index -= 1;
      output.push(table(rows), new Paragraph({ text: '' }));
    } else if (/^\s*(?:-{3,}|\*{3,})\s*$/.test(line)) flush();
    else if (bullet) { flush(); output.push(new Paragraph({ children: runs(bullet[1]), bullet: { level: 0 }, spacing: { after: 80, line: 320 } })); }
    else if (numbered) {
      flush();
      if (!inNumbered) { listInstance += 1; inNumbered = true; }
      output.push(new Paragraph({ children: runs(numbered[1]), numbering: { reference: 'ordered', level: 0, instance: listInstance }, spacing: { after: 80, line: 320 } }));
    } else if (/^>\s?/.test(line)) { flush(); output.push(new Paragraph({ children: runs(line.replace(/^>\s?/, '')), indent: { left: 720, right: 720 }, spacing: { after: 160, line: 320 } })); }
    else paragraph.push(line.trim());
  }
  flush();
  return output;
}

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

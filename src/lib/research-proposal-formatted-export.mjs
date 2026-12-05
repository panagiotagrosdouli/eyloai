import { Document, HeadingLevel, Packer, Paragraph, TextRun, Footer, PageNumber } from 'docx';
import { jsPDF } from 'jspdf';

export function proposalExportLines(markdown) {
  if (typeof markdown !== 'string' || !markdown.trim()) throw new TypeError('Proposal text is required.');
  return markdown.split(/\r?\n/).map(line => {
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    const value = (heading ? heading[2] : line).replace(/\[([^\]\n]+)\]\(<([^>\n]+)>\)/g, '$1 ($2)').replace(/\*\*([^*\n]+)\*\*/g, '$1');
    return { level: heading ? Math.min(heading[1].length, 3) : 0, text: value.replace(/^>\s?/, '').replace(/^[-]\s/, '• ') };
  });
}
export async function createResearchProposalDocx(markdown) {
  const headings = [undefined, HeadingLevel.TITLE, HeadingLevel.HEADING_1, HeadingLevel.HEADING_2];
  const children = proposalExportLines(markdown).map(line => new Paragraph({
    ...(line.level ? { heading: headings[line.level], keepNext: true } : {}),
    children: [new TextRun({ text: line.text, font: 'Calibri' })],
    spacing: { after: line.text ? 100 : 40 },
  }));
  const document = new Document({ creator: 'EYLO', title: 'Research proposal draft', sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1100, bottom: 1100, left: 1100, right: 1100 } } },
    footers: { default: new Footer({ children: [new Paragraph({ children: [new TextRun('Researcher-reviewed draft · Page '), new TextRun({ children: [PageNumber.CURRENT] })] })] }) },
    children,
  }] });
  return Packer.toBlob(document);
}
function encodeFont(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
export async function createResearchProposalPdf(markdown, fonts = {}) {
  const { regularFont, boldFont } = fonts;
  if (!(regularFont instanceof ArrayBuffer) || !(boldFont instanceof ArrayBuffer)) throw new Error('Unicode fonts are required.');
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true, putOnlyUsedFonts: true });
  pdf.addFileToVFS('Proposal-normal.ttf', encodeFont(regularFont));
  pdf.addFont('Proposal-normal.ttf', 'Proposal', 'normal');
  pdf.addFileToVFS('Proposal-bold.ttf', encodeFont(boldFont));
  pdf.addFont('Proposal-bold.ttf', 'Proposal', 'bold');
  const width = pdf.internal.pageSize.getWidth(), height = pdf.internal.pageSize.getHeight(), margin = 52;
  let y = margin;
  for (const line of proposalExportLines(markdown)) {
    if (!line.text) { y += 5; continue; }
    const size = line.level === 1 ? 19 : line.level ? 13 : 10.5;
    const step = size * 1.4;
    pdf.setFont('Proposal', line.level ? 'bold' : 'normal');
    pdf.setFontSize(size);
    pdf.setTextColor(line.level ? 25 : 45, line.level ? 55 : 45, line.level ? 85 : 45);
    const wrapped = pdf.splitTextToSize(line.text, width - margin * 2);
    if (line.level && y + step * 2 > height - margin) { pdf.addPage(); y = margin; }
    for (const text of wrapped) {
      if (y + step > height - margin) { pdf.addPage(); y = margin; }
      pdf.text(text, margin, y, { baseline: 'top' }); y += step;
    }
    y += line.level ? 8 : 4;
  }
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page); pdf.setFont('Proposal', 'normal'); pdf.setFontSize(8); pdf.setTextColor(100);
    pdf.text('Researcher-reviewed draft · ' + page + '/' + pages, width / 2, height - 25, { align: 'center' });
  }
  return pdf.output('blob');
}

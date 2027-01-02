// The Markdown a manuscript may use, read once for Word, LaTeX and print.
export const cleanText = value => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
export const INLINE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\^[^^\s]{1,40}\^|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>]+)/g;
const cells = line => line.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
const isRow = line => /^\s*\|.*\|\s*$/.test(line || '');

export function manuscriptBlocks(markdown) {
  const output = [], lines = cleanText(markdown).split(/\r?\n/);
  let paragraph = [], titled = false, instance = 0;
  const flush = () => { if (paragraph.length) output.push({ type: 'paragraph', text: paragraph.join(' ') }); paragraph = []; };
  const list = (type, item) => {
    flush();
    const last = output.at(-1);
    if (last?.type === type && last.open) last.items.push(item);
    else output.push({ type, items: [item], open: true, ...(type === 'numbers' ? { instance: instance += 1 } : {}) });
  };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    const bullet = line.match(/^\s*[-*+]\s+(.+)$/), numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (line.trim() && !bullet && !numbered && output.at(-1)) output.at(-1).open = false;
    if (/^```/.test(line)) {
      flush();
      const code = [];
      for (index += 1; index < lines.length && !/^```/.test(lines[index]); index += 1) code.push(lines[index]);
      output.push({ type: 'code', lines: code });
    } else if (!line.trim()) flush();
    else if (heading) {
      flush();
      const title = heading[1].length === 1 && !titled;
      titled ||= title;
      output.push(title ? { type: 'title', text: heading[2] } : { type: 'heading', level: Math.max(1, heading[1].length - 1), text: heading[2] });
    } else if (isRow(line) && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[index + 1] || '')) {
      flush();
      const rows = [cells(line)];
      for (index += 2; isRow(lines[index]); index += 1) rows.push(cells(lines[index]));
      index -= 1;
      output.push({ type: 'table', rows });
    } else if (/^\s*(?:-{3,}|\*{3,})\s*$/.test(line)) flush();
    else if (bullet) list('bullets', bullet[1]);
    else if (numbered) list('numbers', numbered[1]);
    else if (/^>\s?/.test(line)) { flush(); output.push({ type: 'quote', text: line.replace(/^>\s?/, '') }); }
    else paragraph.push(line.trim());
  }
  flush();
  return output;
}

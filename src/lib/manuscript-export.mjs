import { INLINE, manuscriptBlocks } from './manuscript-blocks.mjs';
import { citationKey, citationStyle } from './paper-citations.mjs';

const TEX = { '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '$': '\\$', '&': '\\&', '#': '\\#', '%': '\\%', '_': '\\_', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}' };
export const texEscape = value => [...String(value)].map(character => TEX[character] ?? character).join('');
const urlEscape = value => value.replace(/[\\{}]/g, '').replace(/[%#]/g, '\\$&');
const CITE = /\[(@[^\]\n]{1,600})\]/;

function texInline(value, keys) {
  return String(value).split(new RegExp(`${CITE.source}|${INLINE.source}`, 'g')).filter(part => part !== undefined && part !== '').map(part => {
    if (part.startsWith('@')) {
      const parts = part.split(/\s*;\s*/).map(item => item.match(/^@([^,\s]+)(?:,\s*(.+))?$/));
      if (!parts.every(match => match && keys.has(match[1].slice(-8)))) return texEscape(`[${part}]`);
      if (parts.length === 1 || parts.every(match => !match[2])) return `\\citep${parts[0][2] && parts.length === 1 ? `[${texEscape(parts[0][2])}]` : ''}{${parts.map(match => keys.get(match[1].slice(-8))).join(',')}}`;
      // natbib accepts one page note per command.
      return parts.map(match => `\\citep${match[2] ? `[${texEscape(match[2])}]` : ''}{${keys.get(match[1].slice(-8))}}`).join(' ');
    }
    if (/^\*\*[^*]+\*\*$/.test(part)) return `\\textbf{${texEscape(part.slice(2, -2))}}`;
    if (/^\*[^*]+\*$/.test(part)) return `\\emph{${texEscape(part.slice(1, -1))}}`;
    if (/^`[^`]+`$/.test(part)) return `\\texttt{${texEscape(part.slice(1, -1))}}`;
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (link) return `\\href{${urlEscape(link[2])}}{${texEscape(link[1])}}`;
    if (/^https?:\/\//.test(part)) return `\\url{${urlEscape(part)}}`;
    return texEscape(part);
  }).join('');
}

/** LaTeX that cites through BibTeX, so a journal's own class can restyle it. */
export function manuscriptLatex(body, compiled, bibliographyName) {
  const keys = new Map(compiled.references.map(item => [citationKey(item.paper).slice(-8), citationKey(item.paper)]));
  const numeric = compiled.references.some(item => item.number !== null);
  const blocks = manuscriptBlocks(body);
  const inline = value => texInline(value, keys);
  const greek = /\p{Script=Greek}/u.test(body);
  const title = blocks.find(block => block.type === 'title');
  const text = blocks.filter(block => block !== title).map(block => {
    switch (block.type) {
      case 'heading': {
        if (/^abstract$|^περίληψη$/i.test(block.text.trim())) return `\\section*{${inline(block.text)}}`;
        return `\\${['section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph'][Math.min(block.level, 5) - 1]}{${inline(block.text)}}`;
      }
      case 'bullets': return `\\begin{itemize}\n${block.items.map(item => `  \\item ${inline(item)}`).join('\n')}\n\\end{itemize}`;
      case 'numbers': return `\\begin{enumerate}\n${block.items.map(item => `  \\item ${inline(item)}`).join('\n')}\n\\end{enumerate}`;
      case 'quote': return `\\begin{quote}\n${inline(block.text)}\n\\end{quote}`;
      case 'code': return `\\begin{verbatim}\n${block.lines.join('\n').replaceAll('\\end{verbatim}', '\\end {verbatim}')}\n\\end{verbatim}`;
      case 'table': {
        const width = Math.max(...block.rows.map(row => row.length));
        const line = row => `${Array.from({ length: width }, (_, index) => inline(row[index] || '')).join(' & ')} \\\\`;
        return `\\begin{center}\n\\begin{tabular}{${'l'.repeat(width)}}\n\\hline\n${line(block.rows[0])}\n\\hline\n${block.rows.slice(1).map(line).join('\n')}\n\\hline\n\\end{tabular}\n\\end{center}`;
      }
      default: return inline(block.text);
    }
  }).join('\n\n');
  return [
    '% Made with EYLO. Compile with XeLaTeX or LuaLaTeX, then BibTeX, then XeLaTeX twice.',
    greek ? '% Greek text needs XeLaTeX or LuaLaTeX.' : '% pdfLaTeX also works for this file.',
    '\\documentclass[12pt]{article}', '\\usepackage{iftex}', '\\ifPDFTeX', '  \\usepackage[T1]{fontenc}', '\\else', '  \\usepackage{fontspec}',
    ...(greek ? ['  % Use the first installed font that has Greek letters.', '  \\IfFontExistsTF{Times New Roman}{\\setmainfont{Times New Roman}}{\\IfFontExistsTF{FreeSerif}{\\setmainfont{FreeSerif}}{\\setmainfont{DejaVu Serif}}}'] : []), '\\fi',
    '\\usepackage[margin=2.5cm]{geometry}', `\\usepackage[${numeric ? 'numbers,sort&compress' : 'authoryear,round'}]{natbib}`, '\\usepackage[hidelinks]{hyperref}',
    '', `\\title{${title ? inline(title.text) : 'Untitled'}}`, '\\author{}', '\\date{}', '', '\\begin{document}', '\\maketitle', '', text, '',
    ...(compiled.references.length ? [`\\bibliographystyle{${numeric ? 'unsrtnat' : 'plainnat'}}`, `\\bibliography{${bibliographyName}}`, ''] : []), '\\end{document}', '',
  ].join('\n');
}

const html = value => String(value).replace(/[&<>"']/g, character => `&#${character.charCodeAt(0)};`);
const htmlInline = value => String(value).split(INLINE).filter(Boolean).map(part => {
  if (/^\*\*[^*]+\*\*$/.test(part)) return `<strong>${html(part.slice(2, -2))}</strong>`;
  if (/^\*[^*]+\*$/.test(part)) return `<em>${html(part.slice(1, -1))}</em>`;
  if (/^`[^`]+`$/.test(part)) return `<code>${html(part.slice(1, -1))}</code>`;
  if (/^\^[^^]+\^$/.test(part)) return `<sup>${html(part.slice(1, -1))}</sup>`;
  const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
  return link ? `<a href="${html(link[2])}">${html(link[1])}</a>` : html(part);
}).join('');

/** A print-ready page. The browser's "Save as PDF" keeps every script and font. */
export function manuscriptHtml(compiled, { title = 'Manuscript', language = 'en' } = {}) {
  const body = manuscriptBlocks(compiled.text).map(block => {
    switch (block.type) {
      case 'title': return `<h1>${htmlInline(block.text)}</h1>`;
      case 'heading': return `<h${Math.min(6, block.level + 1)}>${htmlInline(block.text)}</h${Math.min(6, block.level + 1)}>`;
      case 'bullets': return `<ul>${block.items.map(item => `<li>${htmlInline(item)}</li>`).join('')}</ul>`;
      case 'numbers': return `<ol>${block.items.map(item => `<li>${htmlInline(item)}</li>`).join('')}</ol>`;
      case 'quote': return `<blockquote>${htmlInline(block.text)}</blockquote>`;
      case 'code': return `<pre>${html(block.lines.join('\n'))}</pre>`;
      case 'table': return `<table><thead><tr>${block.rows[0].map(cell => `<th>${htmlInline(cell)}</th>`).join('')}</tr></thead><tbody>${block.rows.slice(1).map(row => `<tr>${row.map(cell => `<td>${htmlInline(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      default: return `<p>${htmlInline(block.text)}</p>`;
    }
  }).join('\n');
  const bracket = citationStyle(compiled.style).id === 'ieee';
  const references = compiled.references.length ? `<section class="references"><h2>${html(compiled.heading)}</h2>${compiled.references.map(item => `<p>${item.number === null ? '' : bracket ? `[${item.number}] ` : `${item.number}. `}${htmlInline(item.text)}</p>`).join('')}</section>` : '';
  return `<!doctype html><html lang="${html(language)}"><head><meta charset="utf-8"><title>${html(title)}</title><style>
@page{size:A4;margin:2.5cm}body{font:12pt/1.6 "Times New Roman","Liberation Serif",serif;color:#000}h1{font-size:18pt;text-align:center;line-height:1.25;margin:0 0 18pt}h2{font-size:14pt}h3{font-size:12.5pt}h2,h3,h4{break-after:avoid;margin:16pt 0 6pt}p{margin:0 0 9pt;orphans:2;widows:2}blockquote{margin:0 1.2cm 9pt}table{border-collapse:collapse;width:100%;margin:0 0 12pt}th,td{border:1px solid #888;padding:4pt 6pt;text-align:left;vertical-align:top}tr{break-inside:avoid}pre{font-size:9.5pt;white-space:pre-wrap}a{color:inherit;text-decoration:none}.references p{padding-left:1.25cm;text-indent:-1.25cm;overflow-wrap:anywhere}
</style></head><body>${body}${references}</body></html>`;
}

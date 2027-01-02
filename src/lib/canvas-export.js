import { citationKey, compileManuscript, manuscriptMarkdown } from './paper-citations.mjs';
import { toBibTeX, toRIS } from '@/utils/citation-export';

export function download(content, name, type) {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const anchor = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const fileName = (question, extension) => `${String(question || '').normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 70) || 'eylo-review'}.${extension}`;

/** Every format is made on this device from the same checked draft. */
export async function exportCanvas(format, { draft, papers, question, style }) {
  if (format === 'bib') return download(toBibTeX(papers, { keyFor: citationKey }), fileName(question, 'bib'), 'application/x-bibtex;charset=utf-8');
  if (format === 'ris') return download(toRIS(papers), fileName(question, 'ris'), 'application/x-research-info-systems;charset=utf-8');
  const compiled = compileManuscript(draft, papers, style);
  if (format === 'md') return download(manuscriptMarkdown(compiled), fileName(question, 'md'), 'text/markdown;charset=utf-8');
  if (format === 'docx') {
    const { createManuscriptDocx } = await import('./manuscript-docx.mjs');
    return download(await createManuscriptDocx(compiled), fileName(question, 'docx'));
  }
  const { manuscriptHtml } = await import('./manuscript-export.mjs');
  const frame = document.createElement('iframe');
  frame.title = 'Print preview'; frame.setAttribute('sandbox', 'allow-same-origin allow-modals'); frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.srcdoc = manuscriptHtml(compiled, { title: fileName(question, 'pdf').replace(/\.pdf$/, ''), language: /\p{Script=Greek}/u.test(draft) ? 'el' : 'en' });
  await new Promise(resolve => { frame.onload = resolve; document.body.append(frame); });
  frame.contentWindow.addEventListener('afterprint', () => frame.remove(), { once: true });
  frame.contentWindow.print();
}

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { manuscriptBlocks } from '../src/lib/manuscript-blocks.mjs';
import { manuscriptHtml, manuscriptLatex, texEscape } from '../src/lib/manuscript-export.mjs';
import { citationKey, compileManuscript } from '../src/lib/paper-citations.mjs';
import { toBibTeX } from '../src/utils/citation-export.js';

const uuid = start => `${start}-0000-4000-8000-000000000001`;
const paper = (id, family, given, title, year) => ({ id: uuid(id), title, year, citation_metadata: { authors: [{ family, given }, { family: 'Doe', given: 'John' }], container: 'Journal of Examples', volume: '12', issue: '3', pages: '45-67', year, type: 'journal-article', publisher: 'House' }, doi: `10.5555/${id}` });
const papers = [paper('1a2b3c4d', 'Smith', 'Jane A.', 'Costs & benefits: 50% of_it', 2021), paper('2a2b3c4d', 'Müller', 'Zoë', 'Second study', 2020)];
const [one, two] = papers.map(citationKey);
const body = `# A 100% real title\n\n## Abstract\n\nShort.\n\n## Methods & data\n\nCost was $5 [@${one}, p. 3]. Both agree [@${one}; @${two}]. See [site](https://example.org/a_b#c) and **bold**, *it*.\n\n1. first\n2. second\n\n- a_b\n\n| A | B |\n|---|---|\n| 1 | 2% |\n\n> quoted\n\nUnknown [@gone2020-ffffffff].`;

test('added styles format names, numbers and superscripts their own way', () => {
  const show = style => compileManuscript(`X [@${one}].`, papers, style);
  assert.equal(show('harvard').references[0].text, "Smith, J.A. and Doe, J. (2021) 'Costs & benefits: 50% of_it', *Journal of Examples*, 12(3), pp. 45–67. Available at: https://doi.org/10.5555/1a2b3c4d.");
  assert.equal(show('harvard').text, 'X (Smith and Doe, 2021).');
  assert.equal(show('ama').references[0].text, 'Smith JA, Doe J. Costs & benefits: 50% of_it. *Journal of Examples*. 2021;12(3):45-67. doi:10.5555/1a2b3c4d');
  assert.equal(show('ama').text, 'X ^1^.');
  assert.equal(show('nature').references[0].text, 'Smith, J. A. & Doe, J. Costs & benefits: 50% of_it. *Journal of Examples* **12**, 45–67 (2021). https://doi.org/10.5555/1a2b3c4d');
  assert.match(manuscriptHtml(show('ama')), /X <sup>1<\/sup>\./);
});

test('blocks keep lists, tables and headings apart', () => {
  assert.deepEqual(manuscriptBlocks(body).map(block => block.type), ['title', 'heading', 'paragraph', 'heading', 'paragraph', 'numbers', 'bullets', 'table', 'quote', 'paragraph']);
});

test('the printed page cannot carry script from a draft', () => {
  const html = manuscriptHtml(compileManuscript('# <script>alert(1)</script>\n\n<img src=x onerror=alert(1)> [x](https://e.org/"onclick="a)', []), { title: '</title><script>' });
  assert.doesNotMatch(html, /<script|<img|"onclick=/);
});

test('LaTeX escapes text, keeps citations and really compiles', t => {
  const compiled = compileManuscript(body, papers, 'apa');
  const tex = manuscriptLatex(body, compiled, 'paper');
  assert.equal(texEscape('a_b & 5% #1 {x} \\y'), 'a\\_b \\& 5\\% \\#1 \\{x\\} \\textbackslash{}y');
  assert.match(tex, new RegExp(`\\\\citep\\[p\\. 3\\]\\{${one}\\}`));
  assert.match(tex, new RegExp(`\\\\citep\\{${one},${two}\\}`));
  assert.match(tex, /\[@gone2020-ffffffff\]/, 'an unmatched citation stays visible');
  try { execFileSync('pdflatex', ['--version'], { stdio: 'ignore' }); } catch { t.skip('pdflatex is not installed'); return; }
  const tempRoot = tmpdir();
  mkdirSync(tempRoot, { recursive: true });
  const folder = mkdtempSync(join(tempRoot, 'eylo-tex-'));
  // Some minimal CI images expose the pdflatex executable but do not ship a
  // usable format database. Treat that as missing optional infrastructure,
  // just as we do when the executable is absent; real manuscript failures
  // still run through the full compilation below when the probe succeeds.
  writeFileSync(join(folder, 'probe.tex'), '\\documentclass{article}\\begin{document}EYLO\\end{document}\\n');
  try {
    execFileSync('pdflatex', ['-no-shell-escape', '-halt-on-error', '-interaction=nonstopmode', 'probe.tex'], { cwd: folder, stdio: 'ignore', timeout: 90_000 });
  } catch {
    t.skip('pdflatex is installed but its format database is unavailable');
    return;
  }
  writeFileSync(join(folder, 'paper.tex'), tex);
  writeFileSync(join(folder, 'paper.bib'), toBibTeX(papers, { keyFor: citationKey }));
  const run = (command, ...args) => execFileSync(command, args, { cwd: folder, stdio: 'pipe', timeout: 90_000 });
  run('pdflatex', '-no-shell-escape', '-halt-on-error', '-interaction=nonstopmode', 'paper.tex');
  run('bibtex', 'paper');
  run('pdflatex', '-no-shell-escape', '-halt-on-error', '-interaction=nonstopmode', 'paper.tex');
  run('pdflatex', '-no-shell-escape', '-halt-on-error', '-interaction=nonstopmode', 'paper.tex');
  const log = readFileSync(join(folder, 'paper.log'), 'latin1');
  assert.doesNotMatch(log, /undefined citations|Citation .* undefined/);
});

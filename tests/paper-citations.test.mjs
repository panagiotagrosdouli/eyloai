import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CITATION_STYLES, checkSectionDraft, citationAuthors, citationKey, citationMetadataFromCrossref, citedKeys, compileManuscript, manuscriptMarkdown, sectionDraftPrompt,
} from '../src/lib/paper-citations.mjs';
import { createManuscriptDocx } from '../src/lib/manuscript-docx.mjs';
import { toBibTeX, toRIS } from '../src/utils/citation-export.js';

const uuid = start => `${start}-0000-4000-8000-000000000001`;
const lecun = { id: uuid('1a2b3c4d'), title: 'Deep learning', doi: '10.1038/nature14539', authors: 'Yann LeCun, Yoshua Bengio, Geoffrey Hinton', source: 'OpenAlex', year: 2015,
  citation_metadata: { authors: [{ family: 'LeCun', given: 'Yann' }, { family: 'Bengio', given: 'Yoshua' }, { family: 'Hinton', given: 'Geoffrey' }], container: 'Nature', volume: '521', issue: '7553', pages: '436-444', year: 2015, type: 'journal-article' } };
const alpha = { id: uuid('2a2b3c4d'), title: 'Alpha study', authors: 'Smith JA, van der Berg K', source: 'PLOS ONE', year: 2020 };
const beta = { id: uuid('3a2b3c4d'), title: 'Beta study', authors: 'John A. Smith, Karl van der Berg', source: 'PLOS ONE', year: 2020, is_retracted: true };
const papers = [lecun, alpha, beta];
const cite = (...list) => `[${list.map(paper => `@${citationKey(paper)}`).join('; ')}]`;

test('each style writes the same record in its own form', () => {
  const expected = {
    apa: 'LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. *Nature*, *521*(7553), 436–444. https://doi.org/10.1038/nature14539',
    mla: 'LeCun, Yann, et al. "Deep learning." *Nature*, vol. 521, no. 7553, 2015, pp. 436–444, https://doi.org/10.1038/nature14539.',
    chicago: 'LeCun, Yann, Yoshua Bengio, and Geoffrey Hinton. 2015. "Deep learning." *Nature* 521 (7553): 436–444. https://doi.org/10.1038/nature14539.',
    ieee: 'Y. LeCun, Y. Bengio, and G. Hinton, "Deep learning," *Nature*, vol. 521, no. 7553, pp. 436–444, 2015, doi: 10.1038/nature14539.',
    vancouver: 'LeCun Y, Bengio Y, Hinton G. Deep learning. Nature. 2015;521(7553):436-444. doi: 10.1038/nature14539',
  };
  const inText = { apa: '(LeCun et al., 2015)', mla: '(LeCun et al.)', chicago: '(LeCun et al. 2015)', ieee: '[1]', vancouver: '(1)' };
  for (const { id } of CITATION_STYLES.filter(style => expected[style.id])) {
    const result = compileManuscript(`Claim ${cite(lecun)}.`, papers, id);
    assert.equal(result.references[0].text, expected[id]);
    assert.equal(result.text, `Claim ${inText[id]}.`);
  }
});

test('works by the same authors in one year are told apart', () => {
  const result = compileManuscript(`One ${cite(beta)}. Two ${cite(alpha)}.`, papers, 'apa');
  assert.equal(result.text, 'One (Smith & van der Berg, 2020b). Two (Smith & van der Berg, 2020a).');
  assert.match(result.references[0].text, /\(2020a\)\. Alpha study/);
});

test('numbered styles follow first use and reuse the number', () => {
  const result = compileManuscript(`A ${cite(beta)} B ${cite(lecun)} C ${cite(beta)} D ${cite(lecun, beta)}`, papers, 'ieee');
  assert.equal(result.text, 'A [1] B [2] C [1] D [2], [1]');
  assert.deepEqual(result.references.map(item => item.number), [1, 2]);
});

test('page numbers survive in the style of the reference', () => {
  const key = citationKey(lecun);
  assert.equal(compileManuscript(`[@${key}, 437]`, papers, 'apa').text, '(LeCun et al., 2015, p. 437)');
  assert.equal(compileManuscript(`[@${key}, p. 437]`, papers, 'mla').text, '(LeCun et al. 437)');
});

test('unknown and unreadable citations stay in the text and are reported', () => {
  const result = compileManuscript('A [@gone2020-ffffffff] B [@oops] C [link](https://x.example)', papers);
  assert.equal(result.text, 'A [@gone2020-ffffffff] B [@oops] C [link](https://x.example)');
  assert.deepEqual([result.unresolved, result.malformed, result.references], [['gone2020-ffffffff'], ['[@oops]'], []]);
});

test('a key still resolves after the saved year or author is corrected', () => {
  const body = `Claim ${cite(alpha)}`;
  assert.match(compileManuscript(body, [{ ...alpha, year: 2021, authors: 'Jones B' }]).text, /\(Jones, 2021\)/);
});

test('retracted and incomplete references are flagged, never completed', () => {
  const bare = { id: uuid('4a2b3c4d'), title: 'Bare record', source: 'OpenAlex' };
  const { issues, references } = compileManuscript(cite(beta, bare), [beta, bare]);
  assert.ok(issues.some(issue => issue.severity === 'high' && /retracted/.test(issue.message)));
  assert.ok(issues.some(issue => /Bare record.*authors, year, journal or publisher/.test(issue.message)));
  assert.doesNotMatch(references.map(item => item.text).join(' '), /OpenAlex/);
});

test('author names from different indexes are read correctly', () => {
  assert.deepEqual(citationAuthors(alpha), [{ family: 'Smith', given: 'J. A.' }, { family: 'van der Berg', given: 'K.' }]);
  assert.deepEqual(citationAuthors({ authors: 'Smith, John' }), [{ family: 'Smith', given: 'John' }]);
  assert.deepEqual(citationAuthors({ authors: 'Νίκη Παπαδοπούλου' }), [{ family: 'Παπαδοπούλου', given: 'Νίκη' }]);
});

test('Crossref details are used only for the requested DOI', () => {
  const message = { DOI: '10.1038/NATURE14539', title: ['Deep <i>learning</i>'], author: [{ family: 'LeCun', given: 'Yann' }], 'container-title': ['Nature'], published: { 'date-parts': [[2015, 5]] }, volume: '521', page: '436-444' };
  const metadata = citationMetadataFromCrossref(message, '10.1038/nature14539');
  assert.deepEqual([metadata.title, metadata.year, metadata.container, metadata.pages], ['Deep learning', 2015, 'Nature', '436-444']);
  assert.equal(citationMetadataFromCrossref(message, '10.1000/other'), null);
});

test('an EYRA draft may cite only the chosen papers', () => {
  assert.equal(checkSectionDraft(`Claim ${cite(lecun)}.`, [lecun]).cited, 1);
  assert.throws(() => checkSectionDraft(`Claim ${cite(alpha)}.`, [lecun]), /not in your selection/);
  assert.throws(() => checkSectionDraft('Claim [@invented2024].', [lecun]), /not in your selection/);
  assert.match(sectionDraftPrompt({ section: 'Introduction', notes: 'n', papers: [lecun] }), new RegExp(citationKey(lecun)));
});

test('exports carry the formatted text, references and matching BibTeX keys', async () => {
  const compiled = compileManuscript(`# Title\n\nClaim ${cite(lecun)}.`, papers);
  assert.match(manuscriptMarkdown(compiled), /\(LeCun et al\., 2015\)\.\n\n## References\n\nLeCun, Y\./);
  const word = new Uint8Array(await (await createManuscriptDocx(compiled)).arrayBuffer());
  assert.deepEqual([...word.slice(0, 2)], [0x50, 0x4b]);
  const bib = toBibTeX([lecun], { keyFor: citationKey });
  assert.ok(bib.startsWith(`@article{${citedKeys(cite(lecun))[0]},`));
  assert.match(bib, /author = \{LeCun, Yann and Bengio, Yoshua and Hinton, Geoffrey\}/);
  assert.match(bib, /journal = \{Nature\}/);
});

test('comma-separated saved authors export as separate people', () => {
  const paper = { title: 'P', authors: 'Jane Smith, John Doe' };
  assert.match(toBibTeX([paper]), /author = \{Jane Smith and John Doe\}/);
  assert.equal(toRIS([paper]).match(/^AU {2}- /gm).length, 2);
  assert.match(toBibTeX([{ title: 'P', authors: 'Smith, John' }]), /author = \{Smith, John\}/);
});

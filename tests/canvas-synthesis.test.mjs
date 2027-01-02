import test from 'node:test';
import assert from 'node:assert/strict';
import { STATUS, access, answerPrompt, buildDraft, canvasPaperId, canvasPapers, canvasSnapshot, checkClaims, checkSynthesis, markQuote, readSnapshot, readableSources, relevance, synthesisPrompt, topicAnswer, topicTerms } from '../src/lib/canvas-synthesis.mjs';
import { buildPassages } from '../src/lib/pdf-evidence.mjs';
import { compactQuery } from '../src/lib/eyra-retrieval-plan.mjs';
import { compileManuscript } from '../src/lib/paper-citations.mjs';

const papers = canvasPapers([
  { id: 'https://openalex.org/W1', title: 'Sleep and memory in adults', authors: 'Ada Smith', year: 2021, doi: '10.1000/one', journal: 'Sleep', open_access: true, summary: 'We studied 120 adults for one year. Longer sleep was associated with better recall after one week in healthy adults.' },
  { id: 'https://openalex.org/W2', title: 'No link between sleep and recall', authors: 'Bo Lee', year: 2022, doi: '10.1000/two', journal: 'Memory', summary: 'In a trial of 90 students we found no association between sleep duration and recall after one week of training.' },
]);
const [one, two] = papers;
const good = { source: 'S1', relation: 'supports', quote: 'Longer sleep was associated with better recall after one week', page: 0 };
const against = { source: 'S2', relation: 'contradicts', quote: 'we found no association between sleep duration and recall after one week', page: 0 };
const status = (evidence, text = 'Longer sleep goes with better recall', strength = 'full') => checkClaims([{ text, strength, evidence }], papers)[0];

test('the quotation decides the status of a claim, never the model', () => {
  assert.equal(status([good]).status, STATUS.SUPPORTED);
  assert.equal(status([good], undefined, 'partial').status, STATUS.PARTIAL);
  assert.equal(status([good, against]).status, STATUS.CONFLICTING);
  assert.equal(status([{ ...good, quote: 'Sleep doubled recall in every adult we measured' }]).status, STATUS.INSUFFICIENT);
  assert.equal(status([{ ...good, source: 'S9' }]).status, STATUS.INSUFFICIENT);
  assert.equal(status([good, { ...good, quote: 'a sentence that this abstract does not contain' }]).status, STATUS.PARTIAL);
  const invented = status([good], 'Longer sleep improved recall by 45%');
  assert.equal(invented.status, STATUS.PARTIAL);
  assert.deepEqual(invented.stray, ['45']);
});

test('a quotation from a PDF is tied to the page that really holds it', () => {
  const pages = [{ page: 1, text: 'Introduction to the study of memory.' }, { page: 7, text: 'Recall improved by 12 points in the long sleep group after training.' }];
  const pdfs = { [one.id]: { pages, passages: buildPassages(pages) } };
  const [claim] = checkClaims([{ text: 'Recall improved by 12 points', strength: 'full', evidence: [{ ...good, quote: 'Recall improved by 12 points in the long sleep group', page: 3 }] }], papers, pdfs);
  assert.equal(claim.evidence[0].page, 7);
  assert.equal(claim.status, STATUS.SUPPORTED);
  assert.match(synthesisPrompt({ question: 'Does sleep help recall?', sources: papers, pdfs }), /\[page 7\] Recall improved/);
});

test('gaps need a known source, and prompts stay inside the request limit', () => {
  const result = checkSynthesis({ themes: [{ title: 'Recall', claims: [{ text: 'A', strength: 'full', evidence: [good] }] }], gaps: [{ text: 'Children were not studied', sources: ['S1', 'S7'] }, { text: 'Invented', sources: ['S9'] }] }, papers);
  assert.deepEqual(result.gaps, [{ text: 'Children were not studied', paperIds: [one.id] }]);
  const long = Array.from({ length: 10 }, (_, index) => ({ ...one, id: String(index).repeat(8), summary: 'word '.repeat(600) }));
  assert.ok(synthesisPrompt({ question: 'q'.repeat(500), sources: long }).length <= 23_500);
  assert.ok(answerPrompt({ question: 'q', request: 'r'.repeat(900), sources: long }).length <= 23_500);
});

test('the draft cites every statement, keeps pages and separates disagreement', () => {
  const synthesis = { themes: [{ title: 'Recall', claims: [
    { text: 'Longer sleep goes with better recall.', status: STATUS.SUPPORTED, evidence: [{ paperId: one.id, quote: good.quote, page: 7, relation: 'supports' }] },
    { text: 'The effect is settled', status: STATUS.CONFLICTING, evidence: [{ paperId: one.id, quote: good.quote, page: 0, relation: 'supports' }, { paperId: two.id, quote: against.quote, page: 0, relation: 'contradicts' }] },
    { text: 'Nobody said this', status: STATUS.INSUFFICIENT, evidence: [] },
  ] }], gaps: [{ text: 'Children were not studied', paperIds: [two.id] }] };
  const draft = buildDraft({ question: 'Does sleep help recall?', synthesis, papers, search: { sources: ['OpenAlex'], found: 24, date: '2027-01-02' } });
  assert.doesNotMatch(draft, /Nobody said this/);
  assert.match(draft, /1 statement was left out/);
  assert.match(draft, /Where the sources disagree/);
  const compiled = compileManuscript(draft, papers, 'apa');
  assert.equal(compiled.unresolved.length + compiled.malformed.length, 0);
  assert.equal(compiled.references.length, 2);
  assert.match(compiled.text, /better recall \(Smith, 2021, p\. 7\)\./);
  assert.match(buildDraft({ question: 'Βοηθά ο ύπνος τη μνήμη;', synthesis: { themes: [], gaps: [] }, papers }), /## Ευρήματα\n\nΟι πηγές που επιλέχθηκαν δεν δίνουν επαρκή τεκμηρίωση/);
});

test('a saved canvas opens again, and stored text cannot claim support it does not have', () => {
  const saved = canvasSnapshot({ question: 'Q', query: 'sleep', papers, chosen: [one.id], synthesis: { themes: [{ title: 'T', claims: [{ text: 'Forged', status: 'supported', evidence: [] }] }], gaps: [] }, answers: [], draft: '# D', notes: 'n', search: { sources: ['arXiv'], found: 3, date: '2027-01-02' } });
  const opened = readSnapshot(JSON.parse(JSON.stringify(saved)));
  assert.equal(opened.synthesis.themes[0].claims[0].status, STATUS.INSUFFICIENT);
  assert.deepEqual(opened.papers.map(paper => paper.id), papers.map(paper => paper.id));
  assert.deepEqual(opened.chosen, [one.id]);
  assert.equal(readSnapshot({ version: 1 }), null);
});

test('relevance and access say only what the record shows', () => {
  assert.equal(canvasPaperId({ doi: 'https://doi.org/10.1000/ONE' }), canvasPaperId({ doi: '10.1000/one' }));
  const match = relevance(one, 'sleep memory children');
  assert.deepEqual(match.missing, ['children']);
  assert.equal(match.score, 67);
  assert.equal(access(one), 'open');
  assert.equal(access(two), 'abstract');
  assert.equal(access({ title: 'x' }), 'record');
  assert.equal(readableSources([{ id: 'a', title: 'x' }, two]).length, 1);
});

test('a quotation is marked inside its abstract', () => {
  assert.deepEqual(markQuote('We saw that longer  sleep helped. End', 'Longer sleep helped'), ['We saw that ', 'longer  sleep helped', '. End']);
  assert.deepEqual(markQuote('Nothing here', 'other words'), ['Nothing here', '', '']);
});

test('a question is searched by its topic, and exact searches are left alone', () => {
  assert.equal(topicTerms('Does sleep improve memory in adults?'), 'sleep memory adults');
  assert.equal(topicTerms('What is the role of CRISPR-Cas9 in HIV treatment?'), 'CRISPR-Cas9 HIV treatment');
  assert.equal(topicTerms('10.1000/xyz?'), '10.1000/xyz?');
  assert.equal(topicTerms('improve memory'), 'improve memory');
  assert.equal(topicTerms('Does it work?'), 'Does it work?');
});

test('Greek questions reach English indexes, and a translation must be search words', () => {
  assert.equal(compactQuery('Βελτιώνει ο ύπνος τη μνήμη στους ενήλικες;', ''), 'sleep memory adults');
  assert.equal(compactQuery('Μειώνει η μεσογειακή διατροφή τον κίνδυνο καρδιαγγειακών;', ''), 'mediterranean diet risk cardiovascular');
  assert.doesNotMatch(compactQuery('Ποιες ζώνες ασφαλείας υπάρχουν;', ''), /animals/);
  assert.equal(topicAnswer({ terms: 'sleep, memory; adults' }), 'sleep memory adults');
  assert.equal(topicAnswer({ terms: 'ύπνος μνήμη' }), '');
  assert.equal(topicAnswer(null), '');
});

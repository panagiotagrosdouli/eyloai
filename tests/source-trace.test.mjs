import assert from 'node:assert/strict';
import test from 'node:test';
import { evidenceSnapshot } from '../src/lib/evidence-snapshot.mjs';
import { traceSentences } from '../src/lib/source-trace.mjs';

test('each field points at the sentence it was read from, even without a conclusion label', () => {
  const summary = 'Background is long. We ran a randomized controlled trial. We enrolled 64 adults. Conclusion: Recall was significantly higher after training.';
  const marked = traceSentences(summary, evidenceSnapshot({ title: 'A study', summary }));
  assert.deepEqual(marked.map(sentence => sentence.kinds), [[], ['design'], ['sample'], ['finding']]);
  assert.equal(marked.map(sentence => sentence.text).join(' '), summary);
});

test('a design read from the title marks no sentence of the abstract', () => {
  const summary = 'We discuss archives. Readers may visit.';
  const snapshot = evidenceSnapshot({ title: 'A systematic review of archives', summary });
  assert.equal(snapshot.design.from, 'title');
  assert.ok(traceSentences(summary, snapshot).every(sentence => sentence.kinds.length === 0));
});

test('missing abstracts produce no sentences', () => {
  assert.deepEqual(traceSentences('', evidenceSnapshot({ title: 'Untitled' })), []);
});

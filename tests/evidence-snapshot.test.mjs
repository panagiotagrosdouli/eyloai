import assert from 'node:assert/strict';
import test from 'node:test';
import { abstractSentences, designCounts, evidenceCsv, evidenceRows, evidenceSnapshot } from '../src/lib/evidence-snapshot.mjs';

const read = (title, summary, type = 'article') => evidenceSnapshot({ title, summary, type });

test('design, sample and finding keep the sentence they came from', () => {
  const result = read('Sleep and recall in adults', 'BACKGROUND: Sleep matters. METHODS: We enrolled 1,204 healthy adults who were randomly assigned to two groups. RESULTS: Recall rose by 3.5 points. CONCLUSIONS: Longer sleep improved recall in this group of adults.');
  assert.equal(result.design.value, 'Randomized trial');
  assert.equal(result.sample.value, '1,204 healthy adults');
  assert.match(result.sample.quote, /^METHODS: We enrolled/);
  assert.equal(result.finding.quote, 'Longer sleep improved recall in this group of adults.');
});

test('a year, a screened pool, a study arm or a population figure is never a sample', () => {
  assert.equal(read('A', 'Care was included during the 2019 pandemic for patients.').sample, null);
  assert.equal(read('A', 'A total of 509 eligible patients underwent screening for the trial.').sample, null);
  assert.equal(read('A', 'IF-P (n = 21) and CR (n = 20) were included.').sample, null);
  assert.equal(read('A', 'Asthma was studied and affects 300 million people worldwide.').sample, null);
  assert.equal(read('A', 'Of the 165 (IMF, n = 84; DCR, n = 81) randomly assigned participants, most completed.').sample.value, '165 randomly assigned participants');
});

test('designs that are only mentioned are not claimed', () => {
  assert.equal(read('Fasting and health', 'Future randomized controlled trials are needed.').design, null);
  assert.equal(read('Fasting and health', 'Patients were randomized to fasting in earlier work.', 'review').design.value, 'Narrative review');
  const review = read('Fasting: a systematic review', 'A total of 27 trials with 900 patients were included.');
  assert.equal(review.design.value, 'Systematic review');
  assert.equal(review.sample.value, '27 trials');
});

test('missing evidence stays missing', () => {
  assert.deepEqual(read('Untitled topic', ''), { hasAbstract: false, design: null, sample: null, finding: null });
  assert.deepEqual(abstractSentences('Scores vs. baseline rose 3.5 points. It held.'), ['Scores vs. baseline rose 3.5 points.', 'It held.']);
});

test('rows count designs and export without spreadsheet formulas', () => {
  const rows = evidenceRows([{ title: '=HYPERLINK("x")', summary: '', year: 2024, is_retracted: true }, { title: 'A cohort study', summary: '' }, { summary: 'no title' }]);
  assert.deepEqual(designCounts(rows), [['Cohort study', 1], ['Not found', 1]]);
  const csv = evidenceCsv(rows);
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  assert.match(csv, /"yes"/);
});

test('a review counts the studies it included, not the ones it found', () => {
  assert.equal(read('A scoping review', 'Of the 137 publications identified, 9 studies were included in the review.').sample.value, '9 studies');
  assert.equal(read('A systematic review', 'We searched 900 records and included 12 randomized trials.').sample.value, '12 randomized trials');
});

test('studies with readable evidence come first and ties keep search order', () => {
  const rows = evidenceRows([{ title: 'First', summary: '' }, { title: 'Second', summary: '' }, { title: 'A cohort study', summary: 'We enrolled 50 adults.' }]);
  assert.deepEqual(rows.map(row => row.paper.title), ['A cohort study', 'First', 'Second']);
});

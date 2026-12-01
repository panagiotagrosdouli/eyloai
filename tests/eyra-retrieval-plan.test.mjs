import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldRetrieve, compactQuery, classifyEyraResearchIntent } from '../src/lib/eyra-retrieval-plan.mjs';

test('research retrieval planner respects explicit modes and Greek/English intent', () => {
  // Pure greetings must not query providers regardless of the selected mode.
  assert.equal(shouldRetrieve('hello', 'research').papers, false);
  assert.equal(shouldRetrieve('hello', 'funding').funding, false);
  assert.equal(shouldRetrieve('hello', 'team').people, false);
  // Explicit research intent must still select the right provider.
  assert.equal(shouldRetrieve('hello, find recent papers on DNA repair', 'research').papers, true);
  assert.equal(shouldRetrieve('hello, find funding for DNA repair', 'funding').funding, true);
  assert.equal(shouldRetrieve('hello, find university researchers', 'team').people, true);
  const scholarly = shouldRetrieve('Αναζήτησε επιστημονική βιβλιογραφία', 'strategy');
  assert.equal(scholarly.papers, true);
  const authors = shouldRetrieve('find university researchers', 'strategy');
  assert.equal(authors.people, true);
  assert.equal(shouldRetrieve('hi', 'startup').papers, false);
});

test('short conversational retrieval query uses bounded workspace anchor', () => {
  const context = 'Research Interests: molecular biology\n- "My lab" [active]: assay work';
  const query = compactQuery('review my work', context);
  assert.ok(query.includes('molecular biology'));
  assert.ok(query.length <= 280);
  assert.equal(compactQuery('A precise research question about DNA repair', ''), 'A precise question about DNA repair');
});

test('retrieval input never creates unbounded provider query strings', () => {
  const content = 'paper '.repeat(1000);
  const query = compactQuery(content, '');
  assert.ok(query.length <= 280);
});

test('Greeklish scholarly requests select the matching retrieval sources', () => {
  assert.equal(shouldRetrieve('Vres erevnes kai arthra gia climate change', 'strategy').papers, true);
  assert.equal(shouldRetrieve('Vres erevnites apo panepistimia', 'strategy').people, true);
  assert.equal(shouldRetrieve('Vres xrimatodotisi kai proskliseis gia AI', 'strategy').funding, true);
});

test('clinical evidence questions activate scholarly retrieval in English, Greek and Greeklish', () => {
  const cases = [
    ['What do randomized controlled trials show about hypertension?', /randomized controlled trials/],
    ['Τι δείχνουν οι κλινικές δοκιμές για την υπέρταση;', /clinical trials/],
    ['Ti dixnoun oi klinikes dokimes gia tin ypertasi?', /clinical trials/],
  ];
  for (const [query, expansion] of cases) {
    const result = classifyEyraResearchIntent(query);
    assert.equal(result.papers, true, query);
    assert.match(compactQuery(query, ''), expansion);
    assert.match(compactQuery(query, ''), /υπέρταση|ypertasi|hypertension/i);
  }
});

test('English clinical trial terminology routes research retrieval without a generic research keyword', () => {
  for (const query of [
    'What does clinical evidence say about sleep?',
    'Summarize controlled trials of cognitive behavioral therapy.',
    'Compare experiments testing retrieval practice.',
  ]) assert.equal(classifyEyraResearchIntent(query).papers, true, query);
});

test('mixed multi-intent requests retain every requested evidence stream', () => {
  const result = classifyEyraResearchIntent(
    'Find papers, erevnites, and funding opportunities for explainable diagnosis', 'strategy',
  );
  assert.deepEqual(result.intents, ['papers', 'people', 'funding']);
  assert.equal(result.multi_intent, true);
  assert.deepEqual(shouldRetrieve('Find papers and funding for causal inference', 'strategy'), {
    papers: true, people: false, funding: true,
  });
});

test('Greek search concepts gain conservative English expansions while original topic words remain', () => {
  const query = compactQuery('Βρες βιβλιογραφία και μελέτες για climate change', '');
  assert.match(query, /climate change/);
  assert.match(query, /literature/);
  assert.match(query, /studies/);
  assert.ok(query.length <= 280);
});

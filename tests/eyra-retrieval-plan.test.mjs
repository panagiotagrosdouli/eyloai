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

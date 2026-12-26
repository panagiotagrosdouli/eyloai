import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('clinical and experimental literature requests retrieve evidence in English, Greek and Greeklish', () => {
  const cases = [
    ['Find randomized controlled trials about hypertension.', /randomized controlled trials/i],
    ['What do clinical studies show about sleep?', /clinical studies/i],
    ['Find intervention studies on retrieval practice.', /intervention studies/i],
    ['Compare controlled experiments on memory.', /controlled experiments/i],
    ['Βρες κλινικές δοκιμές για την υπέρταση.', /clinical trials/i],
    ['Αναζήτησε πειραματικές μελέτες για την ανάκληση.', /experimental studies/i],
    ['Vres klinikes dokimes gia tin ypertasi.', /clinical trials/i],
    ['Psakse peiramatikes meletes gia tin anaklisi.', /experimental studies/i],
  ];
  for (const [query, expansion] of cases) {
    const result = classifyEyraResearchIntent(query, 'strategy');
    assert.equal(result.papers, true, query);
    assert.equal(result.request_kind, 'scientific_literature', query);
    assert.match(compactQuery(query, ''), expansion);
  }
});

test('experimental design requests do not masquerade as literature searches', () => {
  const cases = [
    'Help me design an experimental study protocol for memory retrieval.',
    'Σχεδίασε ένα πειραματικό πρωτόκολλο για την ανάκληση.',
    'Sxediase ena peiramatiko protokollo gia tin anaklisi.',
  ];
  for (const query of cases) {
    const result = classifyEyraResearchIntent(query, 'strategy');
    assert.equal(result.papers, false, query);
    assert.equal(result.request_kind, 'experiment_design', query);
  }
});

test('personal medical requests and unrelated lessons do not trigger scholarly retrieval', () => {
  const cases = [
    ['What dosage should I take for hypertension?', 'medical_information'],
    ['Τι δόση να πάρω για την υπέρταση;', 'medical_information'],
    ['Ti dosi na paro gia tin ypertasi?', 'medical_information'],
    ['Explain what a randomized trial is for my biology class.', 'education'],
    ['What is a trial in probability?', 'education'],
  ];
  for (const [query, kind] of cases) {
    const result = classifyEyraResearchIntent(query, 'strategy');
    assert.equal(result.papers, false, query);
    assert.equal(result.request_kind, kind, query);
  }
});

test('ambiguous clinical phrases do not silently initiate provider searches', () => {
  for (const query of ['Clinical trial methodology', 'Randomized clinical trials']) {
    const result = classifyEyraResearchIntent(query, 'strategy');
    assert.equal(result.papers, false, query);
    assert.equal(result.request_kind, 'ambiguous_scientific', query);
  }
  assert.equal(classifyEyraResearchIntent('Find clinical trials', 'strategy').papers, true);
});

// Preserve the historical #738 corpus against the newer, more specific request-kind contract.
const historicalScientificCases = JSON.parse(readFileSync(new URL('./fixtures/eyra-scientific-intents-v1.json', import.meta.url), 'utf8'));
test('historical scientific intent corpus retains all 28 cases', () => {
  assert.equal(historicalScientificCases.version, 1);
  assert.equal(historicalScientificCases.cases.length, 28);
  assert.deepEqual(new Set(historicalScientificCases.cases.map(item => item.language)), new Set(['en', 'el', 'el-Latn']));
});
for (const item of historicalScientificCases.cases) {
  test('historical scientific intent: ' + item.id, () => {
    const result = classifyEyraResearchIntent(item.prompt, 'strategy');
    if (item.action === 'published_evidence_search') {
      assert.equal(result.request_kind, 'scientific_literature');
      assert.equal(result.papers, true);
    } else if (item.action === 'experiment_design') {
      assert.equal(result.request_kind, 'experiment_design');
      assert.equal(result.papers, false);
    } else {
      assert.ok(!['scientific_literature', 'experiment_design'].includes(result.request_kind));
      assert.equal(result.papers, false);
    }
  });
}

test('comparison within an experiment plan is distinct from a request for published evidence', () => {
  assert.equal(classifyEyraResearchIntent('Plan a laboratory experiment to compare the two assays.', 'strategy').request_kind, 'experiment_design');
  assert.equal(shouldRetrieve('Plan a laboratory experiment to compare the two assays.', 'strategy').papers, false);
  assert.equal(shouldRetrieve('Find papers on how to design a controlled experiment.', 'strategy').papers, true);
});

test('Greek educational requests remain educational in research mode', () => {
  for (const prompt of ['Τι είναι η κλινική δοκιμή;', 'Όρισε την τυχαιοποίηση.', 'Εξήγησε την κλινική δοκιμή για το μάθημα βιολογίας.']) {
    const result = classifyEyraResearchIntent(prompt, 'research');
    assert.equal(result.request_kind, 'education', prompt);
    assert.equal(result.papers, false, prompt);
  }
  assert.equal(shouldRetrieve('Βρες κλινικές δοκιμές για την υπέρταση.', 'research').papers, true);
});

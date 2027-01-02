import test from 'node:test';
import assert from 'node:assert/strict';
import { rankPaperRecords, searchAllPapersWithStatus } from '../src/lib/eyra-api.js';
import { compactQuery } from '../src/lib/eyra-retrieval-plan.mjs';
import { buildScholarlyQuery } from '../src/lib/scholarly-query.mjs';

test('how a question is phrased never hides a paper on its topic', () => {
  const record = { id: 'W9', title: 'Sleep and memory in adults', authors: 'Ada Smith', year: 2021, doi: '10.1000/one', source: 'OpenAlex', source_index: 'OpenAlex', summary: 'Longer sleep was associated with better recall in adults.' };
  for (const query of ['Does sleep improve memory in adults?', 'What do studies show about sleep and memory?', 'sleep memory adults 3 studies']) {
    assert.equal(rankPaperRecords([record], query).length, 1, query);
  }
  assert.equal(rankPaperRecords([record], 'sleep and diabetes').length, 0, 'A missing topic still excludes a paper');
  assert.match(buildScholarlyQuery('europe_pmc', 'Does sleep improve memory?'), /sleep.*memory/);
  assert.doesNotMatch(buildScholarlyQuery('europe_pmc', 'Does sleep improve memory?'), /improve/);
});

test('everyday Greek and Greeklish questions become English topics', () => {
  for (const [question, words] of [
    ['Βελτιώνει ο ύπνος τη μνήμη στους ενήλικες; Δώσε έναν μικρό πίνακα με 3 μελέτες και πηγές.', /^sleep memory adults studies$/],
    ['Θέλω να γράψω εργασία για την κλιματική αλλαγή στην Ελλάδα, από πού να ξεκινήσω;', /^climate change greece$/],
    ['Πόσο αποτελεσματική είναι η ψυχοθεραπεία για την κατάθλιψη;', /^psychotherapy depression$/],
    ['pws epireazei o ypnos ti mnimi', /^sleep memory$/],
    ['na breis arthra gia ton diabhth kai thn askhsh', /diabetes exercise/],
    ['How does sleep affect memory?', /^How does sleep affect memory\?$/],
    ['¿Cómo afecta el sueño a la memoria?', /^¿Cómo/],
  ]) assert.match(compactQuery(question, ''), words, question);
});

test('the shared search sends the English topic of a Greek question to every index', async () => {
  const original = globalThis.fetch, asked = [];
  globalThis.fetch = async url => { asked.push(decodeURIComponent(String(url).replace(/\+/g, ' '))); return Response.json({}); };
  try {
    const greek = await searchAllPapersWithStatus('Βελτιώνει ο ύπνος τη μνήμη στους ενήλικες;', { proxyBaseUrl: 'https://eylo.test/api/discovery' });
    assert.equal(greek.searched_as, 'sleep memory adults');
    assert.ok(asked.length >= 4);
    for (const url of asked) { assert.match(url, /sleep/); assert.doesNotMatch(url, /\p{Script=Greek}/u); }
    const english = await searchAllPapersWithStatus('sleep memory', { proxyBaseUrl: 'https://eylo.test/api/discovery' });
    assert.equal(english.searched_as, '');
  } finally { globalThis.fetch = original; }
});

test('titles and abstracts show characters, not markup', () => {
  const [paper] = rankPaperRecords([{ id: 'W1', title: 'Sleep quality &amp; <i>memory</i> in adults', authors: 'Ada Smith', year: 2021, doi: '10.1000/one', source: 'OpenAlex', source_index: 'OpenAlex', summary: 'p &lt; 0.05 &#8211; sleep and memory.' }], 'sleep memory');
  assert.equal(paper.title, 'Sleep quality & memory in adults');
  assert.equal(paper.summary, 'p < 0.05 – sleep and memory.');
});

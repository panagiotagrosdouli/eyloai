import test from 'node:test';
import assert from 'node:assert/strict';
import { rankPaperRecords } from '../src/lib/eyra-api.js';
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

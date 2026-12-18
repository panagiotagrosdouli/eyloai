import test from 'node:test';
import assert from 'node:assert/strict';
import { searchOpenAlexWorks } from '../src/lib/eyra-api.js';

test('OpenAlex preserves explicit retraction without asserting unknown status', async (t) => {
  const work = { id: 'https://openalex.org/W123', title: 'Example study', type: 'article', authorships: [{ author: { display_name: 'Example Author' } }], publication_year: 2025 };
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ results: [{ ...work, is_retracted: true }, { ...work, id: 'https://openalex.org/W124' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  const records = await searchOpenAlexWorks('example study', 2, 'relevance', { throwOnError: true });
  assert.equal(records.length, 2);
  assert.equal(records[0].is_retracted, true);
  assert.equal(records[0].publication_status, 'retracted');
  assert.equal(records[1].is_retracted, undefined);
});

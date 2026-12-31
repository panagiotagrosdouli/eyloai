import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchMissingAbstracts } from '../src/lib/eyra-api.js';

test('abstracts are matched by DOI, only for papers that lack one', async () => {
  const previous = globalThis.fetch;
  const urls = [];
  let status = 200;
  globalThis.fetch = async url => {
    urls.push(String(url));
    return new Response(JSON.stringify({ resultList: { result: [
      { doi: '10.1000/A', abstractText: '<h4>Methods</h4>We enrolled 40 adults.' },
      { doi: '10.1000/unasked', abstractText: 'Not requested.' },
    ] } }), { status, headers: { 'content-type': 'application/json' } });
  };
  try {
    const found = await fetchMissingAbstracts([{ doi: 'https://doi.org/10.1000/a', summary: '' }, { doi: '10.1000/b', summary: 'Has one.' }, { summary: '' }]);
    assert.deepEqual([...found], [['10.1000/a', 'Methods We enrolled 40 adults.']]);
    assert.match(decodeURIComponent(urls[0]), /dois=10\.1000\/a$/);
    assert.equal((await fetchMissingAbstracts([{ doi: '10.1000/b', summary: 'Has one.' }])).size, 0);
    assert.equal(urls.length, 1);
    status = 503;
    assert.equal((await fetchMissingAbstracts([{ doi: '10.1000/a' }])).size, 0);
  } finally { globalThis.fetch = previous; }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { commonsPhoto, findCampus, findPortrait, normalizeRor } from '../src/lib/research-images.mjs';

test('only Wikimedia Commons image files become photographs, with a page for credit', () => {
  const photo = commonsPhoto('https://commons.wikimedia.org/w/index.php?title=Special:Redirect/file/Universit%C3%A4t%20von%20Athen.jpg', 500);
  assert.equal(photo.src, 'https://commons.wikimedia.org/wiki/Special:FilePath/Universit%C3%A4t%20von%20Athen.jpg?width=500');
  assert.equal(photo.page, 'https://commons.wikimedia.org/wiki/File:Universit%C3%A4t%20von%20Athen.jpg');
  for (const value of ['https://example.org/Special:FilePath/a.jpg', 'http://commons.wikimedia.org/wiki/Special:FilePath/talk.pdf', 'javascript:alert(1)', '', null]) assert.equal(commonsPhoto(value, 500), null);
  assert.equal(normalizeRor('https://ror.org/04gnjpq42'), '04gnjpq42');
  assert.equal(normalizeRor('National University'), '');
});

test('people are matched by ORCID in one request, and failures are asked again later', async () => {
  const previous = globalThis.fetch;
  const queries = [];
  let ok = true;
  globalThis.fetch = async url => {
    queries.push(new URL(url).searchParams.get('query'));
    return ok ? Response.json({ results: { bindings: [{ id: { value: '0000-0001-0000-0001' }, image: { value: 'http://commons.wikimedia.org/wiki/Special:FilePath/Person.jpg' } }] } }) : new Response('', { status: 429 });
  };
  try {
    const [one, two, name] = await Promise.all([findPortrait('0000-0001-0000-0001'), findPortrait('0000-0001-0000-0002'), findPortrait('Ada Lovelace')]);
    assert.match(one.src, /Person\.jpg\?width=250$/);
    assert.equal(two, null);
    assert.equal(name, null);
    assert.equal(queries.length, 1);
    assert.match(queries[0], /wdt:P496/);
    assert.doesNotMatch(queries[0], /Ada/);
    await findPortrait('0000-0001-0000-0001');
    assert.equal(queries.length, 1);
    ok = false;
    assert.equal(await findCampus('04gnjpq42'), null);
    await findCampus('04gnjpq42');
    assert.equal(queries.length, 3);
  } finally { globalThis.fetch = previous; }
});

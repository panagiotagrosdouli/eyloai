import assert from 'node:assert/strict';
import test from 'node:test';
import { commonsPhoto, findCampus, findPortrait, jobLogo, normalizeRor } from '../src/lib/research-images.mjs';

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

test('a university without a photograph shows its own logo, and jobs show the employer logo', async () => {
  const previous = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ results: { bindings: [
    { id: { value: '03cx6bg69' }, image: { value: 'http://commons.wikimedia.org/wiki/Special:FilePath/Hall.jpg' }, logo: { value: 'http://commons.wikimedia.org/wiki/Special:FilePath/Hall%20logo.svg' } },
    { id: { value: '021nxhr62' }, logo: { value: 'http://commons.wikimedia.org/wiki/Special:FilePath/Mark.svg' } },
  ] } });
  try {
    const [hall, mark] = await Promise.all([findCampus('03cx6bg69'), findCampus('021nxhr62')]);
    assert.match(hall.src, /Hall\.jpg/);
    assert.equal(hall.logo, undefined);
    assert.match(mark.src, /Mark\.svg/);
    assert.equal(mark.logo, true);
  } finally { globalThis.fetch = previous; }
  assert.equal(jobLogo('remotive-2091220'), 'https://remotive.com/job/2091220/logo');
  assert.equal(jobLogo('euraxess-12'), '');
});

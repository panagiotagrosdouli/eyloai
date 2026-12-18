import test from 'node:test';
import assert from 'node:assert/strict';
import { createDiscoverySourceSession, retainDiscoveryPapers } from '../src/lib/discovery-source-session.mjs';
import { searchAllPapersWithStatus } from '../src/lib/eyra-api.js';

const profile = { topic: 'sleep learning', goal: 'review', level: 'researcher', recency: 'balanced' };

test('only failed first-page sources are fetched again, including when a successful index is empty', async () => {
  const calls = [];
  const original = globalThis.fetch;
  let failed = true;
  globalThis.fetch = async resource => {
    const id = new URL(resource).searchParams.get('provider');
    calls.push(id);
    if (id === 'crossref' && failed) return Response.json({}, { status: 503 });
    if (id === 'arxiv') return new Response('<feed xmlns="http://www.w3.org/2005/Atom"></feed>');
    return Response.json({ results: [], resultList: { result: [] }, message: { items: [] }, data: [], nextCursorMark: 'cursor+opaque=' });
  };
  try {
    const sourceSession = createDiscoverySourceSession(profile);
    const options = { ...profile, proxyBaseUrl: 'http://127.0.0.1:12345', sourceSession, signal: new AbortController().signal };
    const first = await searchAllPapersWithStatus(profile.topic, options);
    assert.equal(first.available_source_count, 4);
    assert.equal(calls.length, 5);
    assert.equal(sourceSession.has('europe_pmc'), true);
    assert.equal(sourceSession.has('crossref'), false);
    failed = false;
    calls.length = 0;
    const second = await searchAllPapersWithStatus(profile.topic, options);
    assert.deepEqual(calls, ['crossref']);
    assert.equal(second.available_source_count, 5);
    assert.equal(second.europe_pmc_cursor, 'cursor+opaque=');
    calls.length = 0;
    await searchAllPapersWithStatus(profile.topic, { ...options, page: 2, europePmcCursor: second.europe_pmc_cursor });
    assert.equal(calls.length, 5);
    for (const key of Object.keys(profile)) assert.equal(sourceSession.matches({ ...profile, [key]: 'changed' }), false);
  } finally { globalThis.fetch = original; }
});

test('one OpenAlex request runs at a time, independent providers continue and cancellation skips queued requests', async () => {
  const session = createDiscoverySourceSession(profile);
  const controller = new AbortController();
  const { signal } = controller;
  const order = [];
  const blocked = Promise.withResolvers();
  const first = session.run('openalex', () => { order.push('works'); return blocked.promise; }, signal);
  const second = session.run('openalex_authors', () => order.push('authors'), signal);
  await session.run('arxiv', () => order.push('arxiv'), signal);
  assert.ok(order.includes('arxiv') && order.includes('works') && !order.includes('authors'));
  controller.abort();
  blocked.resolve([]);
  await Promise.all([assert.rejects(first, { name: 'AbortError' }), assert.rejects(second, { name: 'AbortError' })]);
  assert.equal(order.includes('authors'), false);
  assert.equal(session.has('openalex'), false);
});

test('retry preserves paginated results and replaces duplicate evidence with merged provenance', () => {
  const existing = [{ _dedupeKey: 'doi1' }, { id: 'page-two' }];
  const ranked = [{ _dedupeKey: 'doi1', indexed_by: ['Crossref', 'OpenAlex'] }, { id: 'new' }];
  assert.deepEqual(retainDiscoveryPapers(existing, ranked), [ranked[0], existing[1], ranked[1]]);
  assert.equal(existing.length, 2);
});

test('queued duplicate OpenAlex requests reuse the first successful result without another upstream call', async () => {
  const session = createDiscoverySourceSession(profile);
  const signal = new AbortController().signal;
  const blocked = Promise.withResolvers();
  let calls = 0;
  const first = session.run('openalex', () => { calls++; return blocked.promise; }, signal);
  const second = session.run('openalex', () => { calls++; return ['unexpected']; }, signal);
  const result = ['first response'];
  blocked.resolve(result);
  assert.deepEqual(await Promise.all([first, second]), [result, result]);
  assert.equal(calls, 1);
});

test('a queued duplicate still retries when the preceding OpenAlex request fails', async () => {
  const session = createDiscoverySourceSession(profile);
  const signal = new AbortController().signal;
  const first = session.run('openalex', async () => { throw new Error('offline'); }, signal);
  const second = session.run('openalex', async () => ['recovered'], signal);
  await assert.rejects(first, /offline/);
  assert.deepEqual(await second, ['recovered']);
  assert.equal(session.has('openalex'), true);
});

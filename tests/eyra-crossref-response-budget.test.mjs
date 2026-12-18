import test from 'node:test';
import assert from 'node:assert/strict';
import { executeProjectTool } from '../server/eyra-tool-executor.mjs';

const identity = { user: { id: 'user-a' }, supabaseUrl: 'https://workspace.example', publicKey: 'fixture', bearer: 'Bearer fixture', explicitPaperSave: true };
const cases = [
  ['research.search_publications', { query: 'research topic' }],
  ['research.lookup_doi', { doi: '10.1234/example' }],
  ['library.save_paper', { doi: '10.1234/example', title: 'Paper title' }],
];
const valid = { DOI: '10.1234/example', title: ['Paper title'], author: [{ given: 'Ada', family: 'Researcher' }] };
const budget = 1_048_576;
const run = (name, args) => executeProjectTool(name, JSON.stringify(args), identity);

test('all Crossref tools reject oversized declared bodies before any workspace request', async () => {
  const prior = globalThis.fetch;
  try {
    for (const [name,args] of cases) {
      let calls = 0;
      globalThis.fetch = async url => {
        calls++;
        assert.equal(new URL(String(url)).hostname, 'api.crossref.org');
        return new Response('{}', { headers: { 'content-length': String(budget + 1) } });
      };
      await assert.rejects(run(name,args), /Crossref metadata.*safety budget/);
      assert.equal(calls,1);
    }
  } finally { globalThis.fetch = prior; }
});

test('streamed body limit cancels excess data even with an understated content length', async () => {
  const prior = globalThis.fetch;
  let cancelled = false;
  try {
    globalThis.fetch = async url => {
      assert.equal(new URL(String(url)).hostname, 'api.crossref.org');
      let sent = 0;
      const body = new ReadableStream({
        pull(controller) {
          if (sent++ < 2) controller.enqueue(new Uint8Array(600000));
        },
        cancel() { cancelled = true; },
      });
      return new Response(body, { headers: { 'content-length': '1' } });
    };
    await assert.rejects(run(...cases[2]), /Crossref metadata.*safety budget/);
    assert.equal(cancelled,true);
  } finally { globalThis.fetch = prior; }
});

test('invalid JSON never reaches a private library request', async () => {
  const prior = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = async url => {
      calls++;
      assert.equal(new URL(String(url)).hostname, 'api.crossref.org');
      return new Response('not json');
    };
    for (const [name,args] of cases) await assert.rejects(run(name,args), /Crossref metadata.*unreadable/);
    assert.equal(calls,3);
  } finally { globalThis.fetch = prior; }
});

test('valid bounded search and lookup preserve source metadata and evidence boundary', async () => {
  const prior = globalThis.fetch;
  try {
    globalThis.fetch = async url => {
      const address = new URL(String(url));
      assert.equal(address.hostname, 'api.crossref.org');
      return new Response(JSON.stringify({message:address.searchParams.has('query.bibliographic') ? {items:[valid]} : valid}));
    };
    const search = await run(...cases[0]);
    assert.equal(search.count,1);
    assert.equal(search.records[0].doi,valid.DOI);
    assert.equal(search.evidence_level,'bibliographic_metadata_only');
    const lookup = await run(...cases[1]);
    assert.equal(lookup.title,'Paper title');
    assert.equal(lookup.evidence_level,'bibliographic_metadata_only');
  } finally { globalThis.fetch = prior; }
});

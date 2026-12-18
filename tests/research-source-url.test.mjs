import test from 'node:test';
import assert from 'node:assert/strict';
import { safeResearchSourceUrl } from '../src/lib/research-source-url.mjs';

test('scholarly source links accept HTTPS and reject unsafe or malformed URLs', () => {
  assert.equal(safeResearchSourceUrl({ url: ' https://publisher.example/article?id=1 ' }), 'https://publisher.example/article?id=1');
  assert.equal(safeResearchSourceUrl({ url: 'http://publisher.example/article' }), '');
  assert.equal(safeResearchSourceUrl({ url: 'javascript:alert(1)' }), '');
  assert.equal(safeResearchSourceUrl({ url: 'https://user:pass@publisher.example/article' }), '');
  assert.equal(safeResearchSourceUrl({ url: 'https://?query=article' }), '');
  assert.equal(safeResearchSourceUrl(null), '');
});

test('scholarly source links can fall back to a validated DOI', () => {
  assert.equal(safeResearchSourceUrl({ url: 'javascript:alert(1)', doi: 'https://doi.org/10.1234/abc.def' }), 'https://doi.org/10.1234/abc.def');
  assert.equal(safeResearchSourceUrl({ doi: '10.1234/unsafe%0aheader' }), '');
  assert.equal(safeResearchSourceUrl({ doi: 'https://attacker.example/10.1234/abc' }), '');
});


test('source links reject coerced and ambiguous metadata while retaining literal DOI fallback', () => {
  const url = 'https://publisher.example/article';
  for (const bad of [[url], { toString: () => url }, 'https:///publisher.example/article',
    'https://publisher.example/a b', 'https://publisher.example/a\\b',
    'https://publisher.example/a\nb', '\t' + url, url + '\u007f']) {
    assert.equal(safeResearchSourceUrl({ url: bad }), '');
    assert.equal(safeResearchSourceUrl({ url: bad, doi: '10.1234/abc' }), 'https://doi.org/10.1234/abc');
  }
  for (const doi of [['10.1234/abc'], { toString: () => '10.1234/abc' },
    '10.1234/..', '10.1234/a/../b', '10.1234/a/./b', '\n10.1234/abc']) {
    assert.equal(safeResearchSourceUrl({ doi }), '');
  }
  assert.equal(safeResearchSourceUrl(Object.assign([], { url })), '');
  assert.equal(safeResearchSourceUrl({ doi: ' 10.1234/a.b/c ' }), 'https://doi.org/10.1234/a.b/c');
  assert.equal(safeResearchSourceUrl({ url: '  HTTPS://PUBLISHER.example/a%20b  ' }), 'https://publisher.example/a%20b');
});

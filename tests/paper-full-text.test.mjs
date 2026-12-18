import test from 'node:test';
import assert from 'node:assert/strict';
import { verifiedPmcArticleBody } from '../src/lib/paper-full-text.mjs';

// Minimal DOM-shaped fixtures; real XML parsing remains browser acceptance work.
const el = (localName, children = [], textContent = '', type = '') => ({
  localName, children, textContent, getAttribute: name => name === 'pub-id-type' ? type : null,
});
const id = (value, type = 'pmc') => el('article-id', [], value, type);
const article = (ids, bodies = [el('body', [], ' Study\n results. ')], extra = []) => el('article', [
  el('front', [el('article-meta', ids)]), ...bodies, ...extra,
]);
const doc = (...articles) => ({
  getElementsByTagName: name => name === 'article' ? articles : [],
  getElementsByTagNameNS: (namespace, name) => namespace === '*' && name === 'article' ? articles : [],
});

test('matches numeric and prefixed PMC article identifiers', () => {
  for (const value of ['12345', 'PMC12345', ' pmc12345 ']) {
    assert.equal(verifiedPmcArticleBody(doc(article([id(value, 'pmcid')])), 'PMC12345'), 'Study results.');
  }
  assert.equal(verifiedPmcArticleBody(doc(article([id('12345'), id('PMC12345', 'pmcid')])), 'PMC12345'), 'Study results.');
});

test('rejects wrong, absent, malformed or conflicting primary PMC identifiers', () => {
  for (const ids of [[], [id('12346')], [id('12345', 'pmid')], [id('PMC012345')], [id('PMC12345'), id('12346', 'pmcid')]]) {
    assert.throws(() => verifiedPmcArticleBody(doc(article(ids)), 'PMC12345'), /identity could not be verified/);
  }
});

test('a matching identifier in a reference or related article is not the selected article identity', () => {
  const reference = el('back', [el('ref-list', [id('PMC12345')])]);
  assert.throws(() => verifiedPmcArticleBody(doc(article([id('12346')], undefined, [reference])), 'PMC12345'), /identity/);
  assert.throws(() => verifiedPmcArticleBody(doc(article([id('12345', 'publisher-id')], undefined, [reference])), 'PMC12345'), /identity/);
});

test('rejects ambiguous article documents and duplicate metadata', () => {
  const matching = article([id('12345')]);
  assert.throws(() => verifiedPmcArticleBody(doc(matching, article([id('12346')])), 'PMC12345'), /identity/);
  assert.throws(() => verifiedPmcArticleBody(doc(), 'PMC12345'), /identity/);
  matching.children[0].children.push(el('article-meta', [id('12345')]));
  assert.throws(() => verifiedPmcArticleBody(doc(matching), 'PMC12345'), /identity/);
});

test('rejects missing, duplicate or empty bodies', () => {
  for (const bodies of [[], [el('body', [], '  ')], [el('body', [], 'One'), el('body', [], 'Two')]]) {
    assert.throws(() => verifiedPmcArticleBody(doc(article([id('12345')], bodies)), 'PMC12345'), /unambiguous article body/);
  }
});

test('malformed requested PMC identities fail closed', () => {
  for (const value of [null, {}, 'PMC0', 'PMC12345 extra', 'PMC012345']) {
    assert.throws(() => verifiedPmcArticleBody(doc(article([id('12345')])), value), /identity/);
  }
});

test('mixed qualified and namespace-prefixed articles are ambiguous in either order', () => {
  const matching = article([id('12345')]);
  const sibling = article([id('12346')]);
  for (const all of [[matching, sibling], [sibling, matching]]) {
    const xml = {
      getElementsByTagName: name => name === 'article' ? [matching] : [],
      getElementsByTagNameNS: (namespace, name) => namespace === '*' && name === 'article' ? all : [],
    };
    assert.throws(() => verifiedPmcArticleBody(xml, 'PMC12345'), /identity could not be verified/);
  }
});

test('preserves rejection of a single namespace-prefixed primary article', () => {
  const matching = article([id('12345')]);
  const xml = {
    getElementsByTagName: () => [],
    getElementsByTagNameNS: (namespace, name) => namespace === '*' && name === 'article' ? [matching] : [],
  };
  assert.throws(() => verifiedPmcArticleBody(xml, 'PMC12345'), /identity could not be verified/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { verifiedPmcArticleBody } from '../src/lib/paper-full-text.mjs';

// Model XML DOM qualified-name vs local-name lookup, observed in Chromium.
const node = (localName, children = [], textContent = '', prefix = '') => ({
  localName, tagName: prefix + localName, children, textContent,
  getAttribute: name => name === 'pub-id-type' ? 'pmc' : null,
});
const article = (id, prefix = '') => node('article', [
  node('front', [node('article-meta', [node('article-id', [], id, prefix)], '', prefix)], '', prefix),
  node('body', [], `Study ${id}`, prefix),
], '', prefix);
const document = (...articles) => ({
  getElementsByTagName: name => articles.filter(a => a.tagName === name),
  getElementsByTagNameNS: (namespace, name) => {
    assert.equal(namespace, '*');
    return articles.filter(a => a.localName === name);
  },
});

test('ARGUS: one matching article remains usable', () => {
  assert.equal(verifiedPmcArticleBody(document(article('12345')), 'PMC12345'), 'Study 12345');
});
test('ARGUS: mismatched article identity remains rejected', () => {
  assert.throws(() => verifiedPmcArticleBody(document(article('99999')), 'PMC12345'), /identity/);
});
test('ARGUS: multiple plain articles remain rejected', () => {
  assert.throws(() => verifiedPmcArticleBody(document(article('12345'), article('99999')), 'PMC12345'), /identity/);
});
test('ARGUS: namespace prefixes must not hide a second article', () => {
  const doc = document(article('12345'), article('99999', 'j:'));
  assert.equal(doc.getElementsByTagName('article').length, 1);
  assert.equal(doc.getElementsByTagNameNS('*', 'article').length, 2);
  assert.throws(() => verifiedPmcArticleBody(doc, 'PMC12345'), /identity/);
});

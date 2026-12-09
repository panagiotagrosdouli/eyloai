import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ensureMarkdownFilename, readEditableDocumentVersion } from '../src/lib/document-markdown.mjs';

test('document filenames always retain Markdown extension within storage bounds', () => {
  for (const name of ['x'.repeat(240), 'x'.repeat(300) + '.md']) {
    const result = ensureMarkdownFilename(name);
    assert.equal(result.length, 240);
    assert.match(result, /\.md$/i);
  }
  assert.equal(ensureMarkdownFilename(' notes.md '), 'notes.md');
  assert.throws(() => ensureMarkdownFilename('\u0000 '), /file name/);
});

test('editor rejects binary historical versions before downloading bytes', async () => {
  let calls = 0;
  await assert.rejects(readEditableDocumentVersion({ mime_type: 'application/pdf' }, async () => { calls++; }), /plain-text/);
  assert.equal(calls, 0);
});

test('editor opens exact supported versions and rejects oversized or invalid content', async () => {
  const version = { id: 'v1', mime_type: 'text/plain' };
  const download = async received => {
    assert.equal(received, version);
    return new Blob(['research note']);
  };
  assert.equal(await readEditableDocumentVersion(version, download), 'research note');
  await assert.rejects(readEditableDocumentVersion(version, download, 4), /editor limit/);
  await assert.rejects(readEditableDocumentVersion(version, async () => null), /could not be read/);
});

test('document editor operations are bound to owner and serialize save versus version restore', () => {
  const page = readFileSync(new URL('../src/pages/DocumentEditor.jsx', import.meta.url), 'utf8');
  assert.match(page, /key=\{JSON\.stringify\(\[user.id, id \|\| 'new'\]\)\}/);
  assert.match(page, /files\.get\(id, ownerId\)/);
  assert.match(page, /files\.addVersion\(id, payload, ownerId\)/);
  assert.match(page, /expectedOwnerId: ownerId/);
  assert.match(page, /files\.download\(item, ownerId\)/);
  assert.match(page, /if \(dirty && !window\.confirm/);
  assert.match(page, /disabled=\{saving \|\| restoring\}/);
  assert.equal((page.match(/operationRef\.current = operation/g) || []).length, 2);
  assert.equal((page.match(/operationRef\.current === operation/g) || []).length, 2);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ensureMarkdownFilename, readEditableDocumentVersion, recoverDocumentDraft, assertDocumentSaveBase } from '../src/lib/document-markdown.mjs';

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

test('historical text preserves Unicode and rejects truncated, invalid or binary bytes', async () => {
  const blob = new Blob(['研究 🧠']);
  const v = { mime_type: 'text/markdown', size_bytes: blob.size };
  assert.equal(await readEditableDocumentVersion(v, async () => blob), '研究 🧠');
  await assert.rejects(readEditableDocumentVersion(v, async () => new Blob(['x'])), /downloaded size/);
  for (const [bytes, reason] of [[[0xc3], /UTF-8/], [[0], /binary/]]) {
    await assert.rejects(readEditableDocumentVersion({ ...v, size_bytes: 1 }, async () => new Blob([new Uint8Array(bytes)])), reason);
  }
  await assert.rejects(readEditableDocumentVersion(v, () => assert.fail('avoid oversized download'), 1), /editor limit/);
});

test('version preview uses the verified reader and returns before replacing any draft', () => {
  const page = readFileSync(new URL('../src/pages/DocumentEditor.jsx', import.meta.url), 'utf8');
  const restore = page.slice(page.indexOf('async function loadSelectedVersion'), page.indexOf('function exportDocument'));
  assert.match(restore, /await readEditableDocumentVersion[\s\S]*?generation !== loadGeneration.current[\s\S]*?if \(previewOnly\) \{\s*setPreview\([^)]+\);\s*return;[\s\S]*?setBody\(text\)/);
  assert.match(page, /preview.id === selectedVersion/);
  assert.match(page, /draftUnavailable && documentReady/);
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

test('document recovery requires review for stale, legacy and uncertain drafts', () => {
  const draft = {name:'Research.md',body:'Draft',baseVersionId:'v1'};
  assert.deepEqual(recoverDocumentDraft(draft,'v1'), {name:'Research.md',body:'Draft',requiresReview:false,uncertain:false});
  assert.equal(recoverDocumentDraft(draft,'v2').requiresReview,true);
  assert.equal(recoverDocumentDraft({name:'Legacy',body:'Draft'},'v1').requiresReview,true);
  assert.equal(recoverDocumentDraft({...draft,uncertain:true},'v1').requiresReview,true);
  assert.equal(recoverDocumentDraft({...draft,uncertain:true},'v1').uncertain,true);
  assert.equal(recoverDocumentDraft({...draft,baseVersionId:null},null).requiresReview,false);
  for (const bad of [null, [], {...draft,name:'x'.repeat(241)}, {...draft,body:123}, {...draft,body:'long'}]) assert.equal(recoverDocumentDraft(bad,'v1',3),null);
});
test('editor pauses uncertain or stale recovery writes and offers review and discard', () => {
  const page = readFileSync(new URL('../src/pages/DocumentEditor.jsx', import.meta.url), 'utf8');
  assert.match(page,/!dirty \|\| requiresReview \|\| uncertainSave/);
  assert.match(page,/dispatched = true;[\s\S]*?uncertain: true[\s\S]*?await files.upload/);
  assert.match(page,/if \(dispatched\) \{\s*setUncertainSave\(true\);\s*setRequiresReview\(true\)/);
  assert.match(page,/Review the currently loaded saved document/);
  assert.match(page,/Discard local draft/);
});

test('document save preflight rejects stale or unverified owner and version identities', () => {
  const expected = { fileId: 'file-a', ownerId: 'owner-a', baseVersionId: 'v1' };
  const version = { id: 'v1', file_id: 'file-a', user_id: 'owner-a' };
  const current = { id: 'file-a', user_id: 'owner-a', latest_version_id: 'v1', versions: [version] };
  assert.doesNotThrow(() => assertDocumentSaveBase(current, expected));
  for (const bad of [null, { ...current, id: 'other' }, { ...current, user_id: 'other' },
    { ...current, latest_version_id: 'v2' }, { ...current, versions: [] },
    { ...current, versions: [{ ...version, file_id: 'other' }] },
    { ...current, versions: [{ ...version, user_id: 'other' }] }]) {
    assert.throws(() => assertDocumentSaveBase(bad, expected), /changed or could not be verified/);
  }
  assert.throws(() => assertDocumentSaveBase(current, { ...expected, baseVersionId: null }), /changed or could not be verified/);
  const page = readFileSync(new URL('../src/pages/DocumentEditor.jsx', import.meta.url), 'utf8');
  assert.ok(page.indexOf('assertDocumentSaveBase(current,') < page.indexOf('dispatched = true;'));
  assert.match(page, /Reload saved version and review draft/);
});

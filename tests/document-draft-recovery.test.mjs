import test from 'node:test';
import assert from 'node:assert/strict';
import { discardDocumentDraft, readDocumentDraft } from '../src/lib/document-draft-recovery.mjs';

function storageWith(entries = {}) {
  const values = new Map(Object.entries(entries));
  return {
    values,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
}

test('reads only a bounded document draft and leaves the stored version untouched', () => {
  const storage = storageWith({ 'draft:u1:file1': JSON.stringify({ name: 'Notes.md', body: 'Recover me' }) });
  assert.deepEqual(readDocumentDraft(storage, 'draft:u1:file1', 20), { name: 'Notes.md', body: 'Recover me' });
  assert.equal(readDocumentDraft(storage, 'draft:u1:file1', 5), null);
  assert.equal(storage.values.has('draft:u1:file1'), true);
});

test('rejects malformed, unbounded and structurally invalid recovery data', () => {
  const storage = storageWith({
    malformed: '{',
    missing: JSON.stringify({ name: 'Notes.md' }),
    oversizedName: JSON.stringify({ name: 'x'.repeat(241), body: '' }),
    oversizedBody: JSON.stringify({ name: 'Notes.md', body: '12345' }),
  });
  for (const key of ['malformed', 'missing', 'oversizedName']) assert.equal(readDocumentDraft(storage, key, 100), null);
  assert.equal(readDocumentDraft(storage, 'oversizedBody', 4), null);
  assert.equal(readDocumentDraft(storage, 'absent'), null);
});

test('discard removes only the selected account and document draft', () => {
  const storage = storageWith({ 'draft:u1:f1': 'first', 'draft:u1:f2': 'second', 'draft:u2:f1': 'other user' });
  assert.equal(discardDocumentDraft(storage, 'draft:u1:f1'), true);
  assert.equal(storage.values.has('draft:u1:f1'), false);
  assert.equal(storage.values.has('draft:u1:f2'), true);
  assert.equal(storage.values.has('draft:u2:f1'), true);
  assert.equal(discardDocumentDraft(storage, ''), false);
});

test('storage failures do not prevent opening a saved document', () => {
  const storage = { getItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  assert.equal(readDocumentDraft(storage, 'draft:u1:f1'), null);
  assert.equal(discardDocumentDraft(storage, 'draft:u1:f1'), false);
});

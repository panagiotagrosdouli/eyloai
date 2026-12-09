import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sameNoteSelection } from '../src/lib/notes-domain.mjs';

test('a first save belongs to the unchanged new-note selection', () => {
  assert.equal(sameNoteSelection(null, null, 2, 2), true);
  assert.equal(sameNoteSelection(undefined, null, 2, 2), true);
  assert.equal(sameNoteSelection({ id: 'existing' }, 'existing', 2, 2), true);
  assert.equal(sameNoteSelection({ id: 'different' }, 'existing', 2, 2), false);
  assert.equal(sameNoteSelection(null, null, 3, 2), false);
  assert.equal(sameNoteSelection({ id: 'newly-selected' }, null, 2, 2), false);
});

test('first-save receipt adopts the saved ID and migrates newer browser recovery', () => {
  const page = readFileSync(new URL('../src/pages/Notes.jsx', import.meta.url), 'utf8');
  assert.match(page, /<OwnedNotes key=\{user.id\} user=\{user\}/);
  assert.match(page, /const sameTarget = sameNoteSelection\(selectedRef.current, targetId, selectionEpochRef.current, targetEpoch\)/);
  assert.match(page, /if \(!targetId && newerEditsExist\) \{[\s\S]*?sessionStorage.setItem\(sessionDraftKey\(ownerId, saved.id\)[\s\S]*?sessionStorage.removeItem\(sessionDraftKey\(ownerId, null\)\)/);
  assert.match(page, /setSelected\(saved\);\s*setBaseline\(editorValue\(saved\)\)/);
  assert.match(page, /ownerRef.current = null;\s*selectionEpochRef.current \+= 1;\s*listEpochRef.current \+= 1/);
  assert.match(page, /receipt\?\.id !== selected.id/);
});

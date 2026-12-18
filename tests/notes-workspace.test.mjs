import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  normalizeNote, normalizeNoteTags, noteMatchesTag, noteToMarkdown, parseNoteRecovery, canAutoSaveNote, verifyNoteSaveReceipt, verifyNoteVersionHistory,
} from '../src/lib/notes-domain.mjs';
import { splitPayload, rowToEntity } from '../src/services/entity-serialization.js';

const migration = readFileSync(new URL('../supabase/migrations/20261112154425_private_notes.sql', import.meta.url), 'utf8');
const repository = readFileSync(new URL('../src/services/supabase-entities.js', import.meta.url), 'utf8');
const page = readFileSync(new URL('../src/pages/Notes.jsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');

test('note normalization trims the title, bounds content and normalizes project links', () => {
  assert.deepEqual(normalizeNote({ title: '  Field notes  ', content: 'raw notes', project_id: '' }), {
    title: 'Field notes', content: 'raw notes', tags: [], project_id: null,
  });
  assert.throws(() => normalizeNote({ title: '', content: '' }), error => error.code === 'NOTE_VALIDATION');
  assert.throws(() => normalizeNote({ title: 'x'.repeat(201), content: '' }), error => error.code === 'NOTE_VALIDATION');
  assert.throws(() => normalizeNote({ title: 'long', content: 'x'.repeat(100_001) }), error => error.code === 'NOTE_VALIDATION');
});

test('note tags are bounded, case-insensitively deduplicated and searchable as exact tags', () => {
  assert.deepEqual(normalizeNoteTags('Methods, reading, methods, , DATA'), ['Methods', 'reading', 'DATA']);
  assert.equal(noteMatchesTag({ tags: ['Methods'] }, 'methods'), true);
  assert.equal(noteMatchesTag({ tags: ['Methods'] }, 'method'), false);
  assert.throws(() => normalizeNoteTags(Array.from({ length: 31 }, (_, index) => `tag${index}`)), error => error.code === 'NOTE_VALIDATION');
  assert.throws(() => normalizeNoteTags(['x'.repeat(41)]), error => error.code === 'NOTE_VALIDATION');
});

test('Markdown export preserves note text and includes tags and project provenance', () => {
  assert.equal(noteToMarkdown({
    title: 'Study plan', content: 'First line\nSecond line', tags: ['methods'], project_title: 'Climate study',
  }), '# Study plan\n\nProject: Climate study\nTags: methods\n\nFirst line\nSecond line\n');
});

test('database migration enforces private notes, owned project links, full text and bounded history', () => {
  assert.match(migration, /alter table public\.notes enable row level security/i);
  assert.match(migration, /revoke all on schema private from public, anon, authenticated/i);
  assert.match(migration, /auth\.uid\(\).*user_id/i);
  assert.match(migration, /notes_search_idx[\s\S]*to_tsvector\('simple'/i);
  assert.match(migration, /p\.id = project_text::uuid and p\.user_id = new\.user_id/i);
  assert.match(migration, /auth\.uid\(\)[\s\S]*is distinct from new\.user_id/i);
  assert.match(migration, /insert into public\.note_versions/i);
  assert.match(migration, /old\.version - 50/i);
  assert.match(migration, /projects_unlink_deleted_notes after delete on public\.projects/i);
  assert.match(migration, /security invoker/i);
  assert.match(migration, /grant execute on function public\.search_notes\(text, integer\) to authenticated/i);
  assert.match(migration, /revoke insert, update, delete on public\.note_versions/i);
  assert.match(migration, /create or replace function private\.capture_note_version\(\)[\s\S]*security definer/i);
  assert.match(migration, /revoke all on function private\.capture_note_version\(\) from public, anon, authenticated/i);
});

test('authenticated Notes repository uses the private search RPC and owner-scoped version reads', () => {
  assert.match(repository, /Note: \{ table: 'notes' \}/);
  assert.match(repository, /rpc\('search_notes'/);
  assert.match(repository, /from\('note_versions'\)[\s\S]*\.eq\('user_id', user\.id\)/);
  assert.match(repository, /updateIfUnchanged\(entityId, patch, expectedUpdatedDate, expectedOwnerId = null\)/);
  assert.deepEqual(splitPayload({ title: 'Example', version: 99 }), { data: { title: 'Example' } });
});

test('Notes page exposes saved CRUD, project links, full-text search, history and export', () => {
  assert.match(page, /base44\.entities\.Note\.create/);
  assert.match(page, /base44\.entities\.Note\.updateIfUnchanged/);
  assert.match(page, /base44\.entities\.Note\.delete/);
  assert.match(page, /base44\.entities\.Note\.search/);
  assert.match(page, /base44\.entities\.Note\.versions/);
  assert.match(page, /Export Markdown/);
  assert.match(page, /Link to a project/);
  assert.match(page, /ownerRef\.current = user\?\.id \|\| null/);
  assert.match(page, /window\.sessionStorage\.setItem/);
  assert.match(page, /saveNoteRef\.current\?\.\(null, true\)/);
  assert.match(page, /Recovered this note’s unsynced browser-tab draft/);
  assert.match(app, /path="\/notes" element=\{<Notes \/>\}/);
});


test('notes search and workspace refresh share latest-request protection', () => {
  assert.equal((page.match(/const epoch = \+\+listEpochRef\.current/g) || []).length, 2);
  assert.match(page, /const query = queryRef\.current/);
  assert.match(page, /query \? base44\.entities\.Note\.search\(query, 100, ownerId\)/);
  assert.match(page, /ownerId !== ownerRef\.current \|\| epoch !== listEpochRef\.current/);
  assert.match(page, /epoch === listEpochRef\.current\) setLoading\(false\)/);
  assert.match(page, /const clearSearch = \(\) => \{\s*queryRef\.current = ''/);
});

test('bounded browser drafts always require review and reject malformed recovered editor fields', () => {
  const value = { version: 1, editor: { title: 'Draft', content: 'Research', tags: ['science'], project_id: '' }, tagInput: 'science' };
  assert.deepEqual(parseNoteRecovery(value), { editor: value.editor, tagInput: 'science', uncertain: false, requiresReview: true });
  assert.equal(parseNoteRecovery({ ...value, uncertain: true }).uncertain, true);
  for (const bad of [null, { ...value, version: 2 }, { ...value, editor: { ...value.editor, content: {} } }, { ...value, editor: { ...value.editor, title: 'a'.repeat(201) } }, { ...value, tagInput: 'a'.repeat(1301) }]) assert.equal(parseNoteRecovery(bad), null);
});
test('auto-save is limited to already-created, dirty and unpaused notes', () => {
  const ready = { noteId: 'note-a', dirty: true, paused: false, saving: false, title: 'Research' };
  assert.equal(canAutoSaveNote(ready), true);
  for (const change of [{ noteId: null }, { dirty: false }, { paused: true }, { saving: true }, { title: ' ' }]) assert.equal(canAutoSaveNote({ ...ready, ...change }), false);
  assert.match(page, /automatic && \(!selected\?\.id \|\| pauseRef.current\)/);
  assert.match(page, /dispatched = true;[\s\S]*?uncertain: true[\s\S]*?await base44.entities.Note.updateIfUnchanged/);
  assert.match(page, /if \(dispatched\) \{\s*pauseSaving\(true\)/);
  assert.match(page, /Reload latest saved note for comparison/);
});

test('note save receipts must confirm exact persisted fields before recovery is cleared', () => {
  const intended = { ...normalizeNote({ title: ' Draft ', content: 'Research', tags: 'Methods', project_id: '' }), project_title: '' };
  const saved = { ...intended, id: 'note-a', user_id: 'owner-a', version: 2, updated_date: '2026-12-13T10:00:00Z' };
  assert.equal(verifyNoteSaveReceipt(saved, intended, 'note-a', 'owner-a'), saved);
  assert.equal(verifyNoteSaveReceipt(saved, intended, null, 'owner-a'), saved);
  for (const patch of [{ id: 'note-b' }, { user_id: 'owner-b' }, { user_id: undefined }, { title: 'Other' }, { content: '' }, { tags: [] }, { project_id: 'other' }, { project_title: 'Other project' }, { project_title: undefined }, { version: 0 }, { version: 2147483648 }, { updated_date: 'invalid' }]) {
    assert.throws(() => verifyNoteSaveReceipt({ ...saved, ...patch }, intended, 'note-a', 'owner-a'), /could not be confirmed/);
  }
  assert.throws(() => verifyNoteSaveReceipt(saved, intended, 'note-a', ''), /could not be confirmed/);
  assert.throws(() => verifyNoteSaveReceipt(null, intended, null, 'owner-a'), /could not be confirmed/);
  const canonical = rowToEntity({ id: 'note-a', user_id: 'owner-a', version: 2, updated_date: saved.updated_date, data: intended });
  assert.equal(Object.keys(canonical).includes('user_id'), false);
  assert.equal(verifyNoteSaveReceipt(canonical, intended, 'note-a', 'owner-a'), canonical);
  assert.ok(page.indexOf('verifyNoteSaveReceipt(saved, savePayload, targetId, ownerId)') >= 0);
  assert.ok(page.indexOf('verifyNoteSaveReceipt(saved, savePayload, targetId, ownerId)') < page.indexOf('if (!newerEditsExist)'));
  assert.match(page, /else if \(automatic\) \{\s*pauseSaving\(true\)/);
});

test('note deep links verify exact owner-scoped records and lock writes during retrieval', () => {
  assert.match(page, /base44\.entities\.Note\.get\(focusId, ownerId\)/);
  assert.match(page, /note\?\.id !== focusId \|\| note\.user_id !== ownerId/);
  assert.match(page, /latest\?\.id !== targetId \|\| latest\.user_id !== ownerId/);
  assert.match(page, /focusLoadingRef\.current = true;\s*setFocusLoading\(true\)/);
  assert.match(page, /if \(!ownerId \|\| savingRef\.current \|\| focusLoadingRef\.current \|\| \(automatic/);
  assert.match(page, /id="note-content" disabled=\{focusLoading\}/);
  assert.match(page, /if \(newDraftRequested \|\| !focusId\) \{\s*focusedNoteRef\.current = ''/);
  assert.match(page, /if \(cancelled \|\| ownerId !== ownerRef\.current \|\| epoch !== selectionEpochRef\.current\) return/);
});

test('note history verifies exact owner, note and typed snapshot before restoration', () => {
  const snapshot = { title: 'Original draft', content: 'Research\n  notes', tags: ['Methods'], project_id: null };
  const row = { id: 'history-1', note_id: 'note-a', user_id: 'owner-a', version: 1, created_date: '2026-12-17T10:00:00Z', snapshot };
  assert.deepEqual(verifyNoteVersionHistory([row], 'note-a', 'owner-a'), [row]);
  assert.deepEqual(verifyNoteVersionHistory([], 'note-a', 'owner-a'), []);
  assert.equal(verifyNoteVersionHistory([{ ...row, snapshot: { title: 'Legacy title' } }], 'note-a', 'owner-a').length, 1);
  for (const patch of [{ note_id: 'note-b' }, { user_id: 'owner-b' }, { user_id: undefined }, { version: 0 }, { version: '1' }, { created_date: 'bad' }, { snapshot: null }, { snapshot: [] }, { snapshot: { ...snapshot, title: '' } }, { snapshot: { ...snapshot, content: {} } }, { snapshot: { ...snapshot, tags: [null] } }, { snapshot: { ...snapshot, project_id: {} } }]) {
    assert.throws(() => verifyNoteVersionHistory([{ ...row, ...patch }], 'note-a', 'owner-a'), /could not be verified/);
  }
  assert.throws(() => verifyNoteVersionHistory([row, { ...row, id: 'history-2' }], 'note-a', 'owner-a'), /could not be verified/);
  assert.throws(() => verifyNoteVersionHistory([row, { ...row, version: 2 }], 'note-a', 'owner-a'), /could not be verified/);
  assert.throws(() => verifyNoteVersionHistory(null, 'note-a', 'owner-a'), /could not be verified/);
  assert.throws(() => verifyNoteVersionHistory([row], 'note-a', ''), /could not be verified/);
  assert.match(page, /setVersions\(verifyNoteVersionHistory\(result, noteId, ownerId\)\)/);
  assert.match(page, /historyEpoch === historyEpochRef.current/);
  assert.match(page, /verifyNoteVersionHistory\(\[version\], selected.id, ownerRef.current\)/);
  assert.match(page, /Load as draft/);
});

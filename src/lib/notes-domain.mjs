export const NOTE_LIMITS = Object.freeze({
  title: 200,
  content: 100_000,
  tags: 30,
  tag: 40,
});

function boundedString(value, limit, label, { required = false } = {}) {
  const normalized = String(value ?? '').trim();
  if (required && !normalized) {
    throw Object.assign(new Error(`${label} is required.`), { code: 'NOTE_VALIDATION' });
  }
  if (normalized.length > limit) {
    throw Object.assign(new Error(`${label} must be ${limit} characters or fewer.`), { code: 'NOTE_VALIDATION' });
  }
  return normalized;
}

export function normalizeNoteTags(value) {
  const source = Array.isArray(value) ? value : String(value ?? '').split(',');
  const seen = new Set();
  const tags = [];
  for (const item of source) {
    const tag = boundedString(item, NOTE_LIMITS.tag, 'Each tag');
    if (!tag) continue;
    const identity = tag.toLowerCase();
    if (seen.has(identity)) continue;
    seen.add(identity);
    tags.push(tag);
    if (tags.length > NOTE_LIMITS.tags) {
      throw Object.assign(new Error(`A note can have at most ${NOTE_LIMITS.tags} tags.`), { code: 'NOTE_VALIDATION' });
    }
  }
  return tags;
}

export function normalizeNote(input = {}) {
  const title = boundedString(input.title, NOTE_LIMITS.title, 'Title', { required: true });
  const content = String(input.content ?? '');
  if (content.length > NOTE_LIMITS.content) {
    throw Object.assign(new Error(`Note content must be ${NOTE_LIMITS.content} characters or fewer.`), { code: 'NOTE_VALIDATION' });
  }
  const projectId = String(input.project_id ?? '').trim();
  return {
    title,
    content,
    tags: normalizeNoteTags(input.tags),
    project_id: projectId || null,
  };
}

export function noteMatchesTag(note, tag) {
  if (!tag) return true;
  return Array.isArray(note.tags) && note.tags.some(value => String(value).toLowerCase() === String(tag).toLowerCase());
}

export function noteToMarkdown(note) {
  const tags = normalizeNoteTags(note.tags);
  const project = String(note.project_title || '').trim();
  const updated = new Date(note.updated_date || '');
  const metadata = [
    !Number.isNaN(updated.getTime()) ? `Updated: ${updated.toISOString()}` : '',
    project ? `Project: ${project}` : '',
    tags.length ? `Tags: ${tags.join(', ')}` : '',
  ].filter(Boolean);
  return `# ${String(note.title || 'Untitled note').trim()}\n\n${metadata.length ? `${metadata.join('\n')}\n\n` : ''}${String(note.content || '')}\n`;
}

/** A new-note selection has no saved ID. Treat null and undefined identically
 * while still rejecting a changed selection generation or saved record. */
export function sameNoteSelection(selected, targetId, currentEpoch, targetEpoch) {
  return (selected?.id ?? null) === (targetId ?? null) && currentEpoch === targetEpoch;
}

/** Only bounded, typed browser drafts may enter the editor. Recovered drafts
 * always require explicit review before any remote write. */
export function parseNoteRecovery(value) {
  const editor = value?.editor;
  if (value?.version !== 1 || !editor || typeof editor !== 'object' || Array.isArray(editor)
    || typeof editor.title !== 'string' || editor.title.length > NOTE_LIMITS.title
    || typeof editor.content !== 'string' || editor.content.length > NOTE_LIMITS.content
    || !Array.isArray(editor.tags) || editor.tags.length > NOTE_LIMITS.tags
    || editor.tags.some(tag => typeof tag !== 'string' || tag.length > NOTE_LIMITS.tag)
    || typeof editor.project_id !== 'string' || editor.project_id.length > 100
    || typeof value.tagInput !== 'string' || value.tagInput.length > 1300) return null;
  return { editor: { title: editor.title, content: editor.content, tags: [...editor.tags], project_id: editor.project_id },
    tagInput: value.tagInput, uncertain: value.uncertain === true, requiresReview: true };
}

export function canAutoSaveNote({ noteId, dirty, paused, saving, title }) {
  return Boolean(noteId && dirty && !paused && !saving && typeof title === 'string' && title.trim());
}

/** Verify the stored note before removing its recoverable editor draft. */
export function verifyNoteSaveReceipt(saved, intended, targetId, ownerId) {
  if (typeof ownerId !== 'string' || !ownerId.trim() || !saved || saved.user_id !== ownerId
    || typeof saved.id !== 'string' || !saved.id.trim()
    || (targetId && saved.id !== targetId)
    || !Number.isSafeInteger(saved.version) || saved.version < 1 || saved.version > 2147483647
    || typeof saved.updated_date !== 'string' || !Number.isFinite(Date.parse(saved.updated_date))
    || saved.title !== intended.title || saved.content !== intended.content
    || !Array.isArray(saved.tags) || JSON.stringify(saved.tags) !== JSON.stringify(intended.tags)
    || saved.project_id !== intended.project_id
    || (Object.hasOwn(intended, 'project_title') && saved.project_title !== intended.project_title)) {
    throw new Error('Note save could not be confirmed. Your draft remains here.');
  }
  return saved;
}

/** Verify private history rows before displaying or restoring any snapshot.
 * Missing optional legacy fields are allowed; malformed fields are not coerced.
 */
export function verifyNoteVersionHistory(rows, noteId, ownerId) {
  const fail = () => { throw new Error('Note version history could not be verified.'); };
  if (typeof noteId !== 'string' || !noteId.trim() || typeof ownerId !== 'string' || !ownerId.trim()
    || !Array.isArray(rows) || rows.length > 50) fail();
  const ids = new Set(), versions = new Set();
  for (const row of rows) {
    const snapshot = row?.snapshot;
    if (!row || typeof row.id !== 'string' || !row.id.trim() || ids.has(row.id)
      || row.note_id !== noteId || row.user_id !== ownerId
      || !Number.isSafeInteger(row.version) || row.version < 1 || row.version > 2147483647 || versions.has(row.version)
      || typeof row.created_date !== 'string' || !Number.isFinite(Date.parse(row.created_date))
      || !snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)
      || typeof snapshot.title !== 'string' || !snapshot.title.trim() || snapshot.title.length > NOTE_LIMITS.title
      || (Object.hasOwn(snapshot, 'content') && (typeof snapshot.content !== 'string' || snapshot.content.length > NOTE_LIMITS.content))
      || (Object.hasOwn(snapshot, 'tags') && (!Array.isArray(snapshot.tags) || snapshot.tags.length > NOTE_LIMITS.tags
        || Array.from(snapshot.tags).some(tag => typeof tag !== 'string' || !tag.trim() || tag.length > NOTE_LIMITS.tag)))
      || (snapshot.project_id != null && (typeof snapshot.project_id !== 'string' || snapshot.project_id.length > 100))) fail();
    ids.add(row.id); versions.add(row.version);
  }
  return rows;
}

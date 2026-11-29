/** Resolve canonical Notes/history only; an unavailable pin never follows latest. */
export async function loadThesisNoteSource({ repository, chapter, projectId, ownerId }) {
  if (!ownerId || !chapter.note_id) throw new Error('The linked Note source is unavailable.');
  if (chapter.note_snapshot) {
    const snapshot = chapter.note_snapshot;
    if (chapter.note_version == null || snapshot.note_id !== chapter.note_id || snapshot.version !== chapter.note_version
      || snapshot.project_id !== projectId || typeof snapshot.title !== 'string'
      || typeof snapshot.content !== 'string' || snapshot.content.length > 100000) {
      throw new Error('The saved project copy does not match this pinned chapter source.');
    }
    let current = null;
    try {
      const value = await repository.get(chapter.note_id, ownerId);
      if (value?.id === chapter.note_id && (!value.project_id || value.project_id === projectId)) current = value;
    } catch { /* the explicit project-owned copy remains available if the Note is gone */ }
    return {
      current,
      source: { id: chapter.note_id, title: snapshot.title, content: snapshot.content, project_id: projectId, version: snapshot.version, updated_date: '', archived_date: 'Project-owned copy' },
    };
  }
  const current = await repository.get(chapter.note_id, ownerId);
  if (current?.id !== chapter.note_id || (current.project_id && current.project_id !== projectId)) throw new Error('The linked Note source is unavailable.');
  if (chapter.note_version == null || current.version === chapter.note_version) return { current, source: current };
  let row;
  try { row = await repository.getVersion(chapter.note_id, chapter.note_version, ownerId); } catch { return { current, source: null }; }
  if (row?.note_id !== chapter.note_id || row?.version !== chapter.note_version || row?.user_id !== ownerId) return { current, source: null };
  const snapshot = row?.snapshot;
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot) || typeof snapshot.content !== 'string' || snapshot.content.length > 100000 || (snapshot.project_id && snapshot.project_id !== projectId)) return { current, source: null };
  return { current, source: { id: current.id, title: typeof snapshot.title === 'string' ? snapshot.title : '', content: snapshot.content, project_id: snapshot.project_id || '', version: row.version, updated_date: '', archived_date: row.created_date || '' } };
}

export function createThesisNoteSnapshot({ note, chapter, projectId }) {
  if (!note || !chapter?.note_id || !projectId || note.id !== chapter.note_id
    || chapter.note_version == null || note.version !== chapter.note_version
    || (note.project_id && note.project_id !== projectId)
    || typeof note.title !== 'string' || typeof note.content !== 'string'
    || note.title.length > 200 || note.content.length > 100000) {
    throw new Error('Refresh and select the exact saved Note version before keeping a project copy.');
  }
  return { note_id: note.id, version: note.version, project_id: projectId, title: note.title, content: note.content };
}

import { readThesis, assertThesisNotes } from './thesis-outline.mjs';

/** Resolve canonical Notes/history only; an unavailable pin never follows latest. */
export async function loadThesisNoteSource({ repository, chapter, projectId, ownerId }) {
  if (!ownerId || !chapter.note_id) throw new Error('The linked Note source is unavailable.');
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

async function verifyThesisOwner(getSession, ownerId) {
  if (typeof ownerId !== 'string' || !ownerId.trim()) throw new Error('The thesis account could not be verified.');
  const session = await getSession({ required: true, validate: true, expectedUserId: ownerId });
  if (session?.user?.id !== ownerId) throw new Error('Your account changed. Reload Thesis Studio.');
}

export async function loadThesisWorkspaceNotes({ repository, project, outline, ownerId, getSession }) {
  await verifyThesisOwner(getSession, ownerId);
  const recent = await repository.list('-updated_date', 1000, ownerId);
  if (!Array.isArray(recent)) throw new Error('The saved Note list could not be verified.');
  const currentNotes = Object.fromEntries(recent.filter(note => note?.id && (!note.project_id || note.project_id === project.id)).map(note => [note.id, note]));
  const notes = { ...currentNotes };
  const linked = outline.chapters.filter(row => row.note_id);
  const exact = await Promise.allSettled(linked.map(chapter => loadThesisNoteSource({ repository, chapter, projectId: project.id, ownerId })));
  exact.forEach((result, index) => {
    const id = linked[index].note_id;
    delete notes[id]; delete currentNotes[id];
    if (result.status === 'fulfilled') { notes[id] = result.value.source; currentNotes[id] = result.value.current; }
  });
  await verifyThesisOwner(getSession, ownerId);
  return { notes, currentNotes };
}

/** Re-read the canonical saved outline instead of exporting a stale editor baseline.
 * Note reads are not a database transaction; unpinned sources may change later.
 */
export async function loadSavedThesisForExport({ projects, repository, projectId, ownerId, getSession }) {
  await verifyThesisOwner(getSession, ownerId);
  const project = await projects.get(projectId, ownerId);
  if (project?.id !== projectId) throw new Error('The saved thesis project is unavailable.');
  const saved = readThesis(project);
  const fresh = await loadThesisWorkspaceNotes({ repository, project, outline: saved, ownerId, getSession });
  assertThesisNotes(saved, fresh.notes, projectId);
  const latest = await projects.get(projectId, ownerId);
  if (latest?.id !== projectId || JSON.stringify(readThesis(latest)) !== JSON.stringify(saved)) {
    throw new Error('The saved thesis outline changed during export. Retry to compile the latest saved outline.');
  }
  await verifyThesisOwner(getSession, ownerId);
  const linked = Object.fromEntries(saved.chapters.filter(row => row.note_id).map(row => [row.note_id, fresh.notes[row.note_id]]));
  return { saved, linked };
}

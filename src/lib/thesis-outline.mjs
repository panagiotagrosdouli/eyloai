export const THESIS_STATUSES = ['planned', 'writing', 'review', 'complete'];
export const blankThesis = () => ({ version: 1, title: '', chapters: [] });
export const blankChapter = () => ({ id: crypto.randomUUID(), title: '', target_words: 1000, status: 'planned', note_id: '', note_version: null, note_snapshot: null, guidance: '' });
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export function validateThesis(outline) {
  if (!outline || outline.version !== 1 || typeof outline.title !== 'string' || outline.title.length > 200 || !Array.isArray(outline.chapters) || outline.chapters.length > 50) throw new Error('Unsupported thesis format or chapter limit.');
  const ids = new Set(), notes = new Set();
  for (const row of outline.chapters) {
    if (!row || !uuid(row.id) || ids.has(row.id) || typeof row.title !== 'string' || !row.title.trim() || row.title.length > 160 || typeof row.guidance !== 'string' || row.guidance.length > 3000 || !Number.isInteger(row.target_words) || row.target_words < 0 || row.target_words > 100000 || !THESIS_STATUSES.includes(row.status)) throw new Error('Each chapter needs a unique ID, title, valid status and target between 0 and 100000 words.');
    ids.add(row.id);
    if (row.note_id !== '' && (!uuid(row.note_id) || notes.has(row.note_id))) throw new Error('Link each authorized note to only one chapter.');
    if (row.note_version != null && (!row.note_id || !Number.isInteger(row.note_version) || row.note_version < 1 || row.note_version > 2147483647)) throw new Error('A source pin requires a linked Note and a valid saved version.');
    if (row.note_snapshot != null) {
      const snapshot = row.note_snapshot;
      if (!row.note_id || row.note_version == null || !snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)
        || Object.keys(snapshot).some(key => !['note_id', 'version', 'project_id', 'title', 'content'].includes(key))
        || snapshot.note_id !== row.note_id || snapshot.version !== row.note_version
        || typeof snapshot.project_id !== 'string' || !snapshot.project_id || snapshot.project_id.length > 100
        || typeof snapshot.title !== 'string' || snapshot.title.length > 200
        || typeof snapshot.content !== 'string' || snapshot.content.length > 100000) throw new Error('A project copy must match its pinned Note and remain within the saved-content limit.');
    }
    if (row.note_id) notes.add(row.note_id);
    if (row.status === 'complete' && !row.note_id) throw new Error('Link a saved note before completing a chapter.');
  }
  if (new TextEncoder().encode(JSON.stringify(outline)).length > 262144) throw new Error('Thesis outline exceeds the 256 KiB workspace limit.');
  return outline;
}
export function readThesis(project) { return validateThesis(project.thesis_outline ?? blankThesis()); }
export function whitespaceWordCount(content) { return typeof content === 'string' && content.trim() ? content.trim().split(/\s+/u).length : 0; }
export function thesisProgress(outline, notes, projectId) {
  validateThesis(outline); let words = 0, target = 0, complete = 0; const unavailable = [];
  for (const chapter of outline.chapters) {
    target += chapter.target_words;
    const note = chapter.note_id ? notes[chapter.note_id] : null;
    if (chapter.note_id && (!note || note.id !== chapter.note_id || (chapter.note_version != null && note.version !== chapter.note_version) || typeof note.content !== 'string' || note.content.length > 100000 || (note.project_id && note.project_id !== projectId))) { unavailable.push(chapter.id); continue; }
    const count = whitespaceWordCount(note?.content); words += count;
    if (chapter.status === 'complete' && count > 0) complete += 1;
  }
  return { words, target, complete, chapters: outline.chapters.length, unavailable };
}
export function assertThesisNotes(outline, notes, projectId) {
  const progress = thesisProgress(outline, notes, projectId);
  if (progress.unavailable.length) throw new Error('A linked note is unavailable or belongs to another project. Refresh notes and review chapter links.');
  for (const chapter of outline.chapters) if (chapter.status === 'complete' && !whitespaceWordCount(notes[chapter.note_id]?.content)) throw new Error('A complete chapter must have nonempty saved note content.');
  return progress;
}
export function thesisMarkdown(outline, notes, projectId) {
  assertThesisNotes(outline, notes, projectId);
  return `# ${outline.title || 'Thesis draft'}\n\nPrivate draft compiled from canonical Notes and any explicitly saved project-owned copies of pinned chapter sources. Chapter statuses are user-reported; word counts use whitespace. This export does not verify citations or academic acceptance.\n\n` + outline.chapters.map(row => `## ${row.title}\n\nStatus: ${row.status}; target: ${row.target_words} words\n\n${row.guidance ? `Chapter guidance: ${row.guidance}\n\n` : ''}${row.note_id ? `Saved note: ${notes[row.note_id].title || 'Untitled note'} (${row.note_id}); version ${notes[row.note_id].version || 'unknown'}; ${row.note_snapshot ? 'project-owned copy of pinned content' : row.note_version == null ? 'follows latest saved Note' : `pinned version ${row.note_version}`}; updated ${notes[row.note_id].updated_date || 'unknown'}${notes[row.note_id].archived_date ? `; archived ${notes[row.note_id].archived_date}` : ''}\n\n${notes[row.note_id].content}` : '[No saved note linked]'}\n`).join('\n');
}
export function thesisComparison(outline) {
  validateThesis(outline);
  return [outline.title || 'Untitled thesis', ...outline.chapters.map(row => `${row.title} | ${row.status} | target ${row.target_words} words\nLinked note: ${row.note_id || 'none'}; source: ${row.note_snapshot ? `project copy of pinned version ${row.note_version}` : row.note_version == null ? 'latest saved' : `pinned version ${row.note_version}`}\n${row.guidance}`)].join('\n\n');
}

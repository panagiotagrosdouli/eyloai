import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FilePlus2, FileUp, History, Link2, Save, Search, Tag, Trash2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { normalizeNote, noteMatchesTag, noteToMarkdown } from '@/lib/notes-domain.mjs';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { mapSmartImportNotes, parseSmartImportCsv } from '@/lib/smart-import-csv.mjs';

const EMPTY_NOTE = { title: '', content: '', tags: [], project_id: '' };

function editorValue(note) {
  return {
    title: note?.title || '',
    content: note?.content || '',
    tags: Array.isArray(note?.tags) ? note.tags : [],
    project_id: note?.project_id || '',
  };
}

function sameNote(left, right) {
  return JSON.stringify(editorValue(left)) === JSON.stringify(editorValue(right));
}

function safeFilename(value) {
  const name = String(value || 'note').trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 70);
  return `${name || 'note'}.md`;
}

function displayDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown date' : date.toLocaleString();
}

function sessionDraftKey(ownerId, noteId) {
  return `eylo:notes:draft:${ownerId}:${noteId || 'new'}`;
}

function smartImportHistoryKey(ownerId) {
  return `eylo:smart-import:v1:${ownerId}`;
}

function readSessionDraft(ownerId, noteId) {
  if (!ownerId) return null;
  try {
    const raw = window.sessionStorage.getItem(sessionDraftKey(ownerId, noteId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || !parsed.editor || typeof parsed.editor !== 'object') return null;
    return {
      editor: editorValue(parsed.editor),
      tagInput: typeof parsed.tagInput === 'string' ? parsed.tagInput.slice(0, 1300) : '',
    };
  } catch {
    return null;
  }
}

export default function Notes() {
  const { user } = useAuth();
  const { search: locationSearch } = useLocation();
  const focusId = new URLSearchParams(locationSearch).get('focus') || '';
  const ownerRef = useRef(user?.id || null);
  const saveNoteRef = useRef(null);
  const importFileRef = useRef(null);
  const savingRef = useRef(false);
  const selectionEpochRef = useRef(0);
  const focusedNoteRef = useRef('');
  const [notes, setNotes] = useState([]);
  const [projects, setProjects] = useState([]);
  const [selected, setSelected] = useState(null);
  const [editor, setEditor] = useState(EMPTY_NOTE);
  const [baseline, setBaseline] = useState(EMPTY_NOTE);
  const [versions, setVersions] = useState([]);
  const [tagInput, setTagInput] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [activeTag, setActiveTag] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [versionError, setVersionError] = useState('');
  const [importPreview, setImportPreview] = useState(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState('');
  const [importNotice, setImportNotice] = useState('');
  const [importedNotes, setImportedNotes] = useState([]);
  const editorRef = useRef(editor);
  const tagInputRef = useRef(tagInput);
  const selectedRef = useRef(selected);
  editorRef.current = editor;
  tagInputRef.current = tagInput;
  selectedRef.current = selected;
  const dirty = !sameNote(editor, baseline) || tagInput.trim() !== baseline.tags.join(', ');

  const projectById = useMemo(() => new Map(projects.map(project => [project.id, project])), [projects]);
  const availableTags = useMemo(() => [...new Set(notes.flatMap(note => Array.isArray(note.tags) ? note.tags : []))].sort((a, b) => a.localeCompare(b)), [notes]);
  const visibleNotes = useMemo(() => notes.filter(note => noteMatchesTag(note, activeTag)), [notes, activeTag]);

  const loadWorkspace = async (ownerId = ownerRef.current) => {
    if (!ownerId || ownerId !== ownerRef.current) return;
    setLoading(true);
    setError('');
    const [noteResult, projectResult] = await Promise.allSettled([
      base44.entities.Note.list('-updated_date', 1000),
      base44.entities.Project.list('-updated_date', 1000),
    ]);
    if (ownerId !== ownerRef.current) return;
    if (noteResult.status === 'fulfilled') setNotes(noteResult.value);
    else setError('Your notes could not be loaded. Check your connection and retry.');
    if (projectResult.status === 'fulfilled') setProjects(projectResult.value);
    else setNotice('Projects could not be loaded. You can still create and edit notes without a project link.');
    setLoading(false);
  };

  useEffect(() => {
    selectionEpochRef.current += 1;
    ownerRef.current = user?.id || null;
    focusedNoteRef.current = '';
    setNotes([]);
    setProjects([]);
    setSelected(null);
    setEditor(EMPTY_NOTE);
    setBaseline(EMPTY_NOTE);
    setVersions([]);
    setTagInput('');
    setSearchInput('');
    setActiveSearch('');
    setActiveTag('');
    setError('');
    setNotice('');
    setVersionError('');
    setImportPreview(null);
    setImportBusy(false);
    setImportError('');
    setImportNotice('');
    setImportedNotes([]);
    if (user?.id) {
      const recovered = readSessionDraft(user.id, null);
      if (recovered && !new URLSearchParams(window.location.search).get('focus')) {
        setEditor(recovered.editor);
        setTagInput(recovered.tagInput);
        setNotice('Recovered a draft saved in this browser tab. It will sync to your account automatically.');
      }
      void loadWorkspace(user.id);
    }
    else setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    const ownerId = user?.id;
    setImportedNotes([]);
    if (!ownerId) return undefined;
    let active = true;
    try {
      const parsed = JSON.parse(window.sessionStorage.getItem(smartImportHistoryKey(ownerId)) || '[]');
      if (!Array.isArray(parsed) || parsed.length > 500) throw new Error('Invalid import history');
      const validEntries = parsed.filter(item => typeof item?.id === 'string');
      void Promise.all(validEntries.map(item => base44.entities.Note.get(item.id, ownerId).catch(() => null)))
        .then(rows => {
          if (active && ownerRef.current === ownerId) setImportedNotes(rows.flatMap((note, index) =>
            note ? [{ ...note, _imported_at_updated_date: validEntries[index].updated_date }] : [],
          ));
      });
    } catch {
      try { window.sessionStorage.removeItem(smartImportHistoryKey(ownerId)); } catch { /* Session storage may be unavailable. */ }
    }
    return () => { active = false; };
  }, [user?.id]);

  const loadVersions = async (noteId, ownerId = ownerRef.current) => {
    setVersionError('');
    try {
      const result = await base44.entities.Note.versions(noteId, 50, ownerId);
      if (ownerId === ownerRef.current) setVersions(result);
    } catch {
      if (ownerId === ownerRef.current) {
        setVersions([]);
        setVersionError('Version history is unavailable. Your current note remains editable.');
      }
    }
  };

  const chooseNote = async (note) => {
    if (dirty && !window.confirm('Discard unsaved changes?')) return;
    if (dirty) {
      try { window.sessionStorage.removeItem(sessionDraftKey(ownerRef.current, selected?.id || null)); } catch { /* Browser storage can be unavailable. */ }
    }
    selectionEpochRef.current += 1;
    const next = editorValue(note);
    const recovered = note ? readSessionDraft(ownerRef.current, note.id) : null;
    setSelected(note);
    setEditor(recovered?.editor || next);
    setBaseline(next);
    setTagInput(recovered?.tagInput ?? next.tags.join(', '));
    setNotice(recovered ? 'Recovered this note’s unsynced browser-tab draft. It will sync automatically.' : '');
    setVersions([]);
    if (note) await loadVersions(note.id);
  };
  const chooseNoteRef = useRef(chooseNote);
  chooseNoteRef.current = chooseNote;

  useEffect(() => {
    if (!focusId || loading || !user?.id || focusedNoteRef.current === focusId) return;
    focusedNoteRef.current = focusId;
    const match = notes.find(note => String(note.id) === focusId);
    if (match) { void chooseNoteRef.current(match); return; }
    if (dirty && !window.confirm('Discard unsaved changes to open the requested note?')) return;
    const ownerId = ownerRef.current, epoch = ++selectionEpochRef.current;
    let cancelled = false;
    setSelected(null); setEditor(EMPTY_NOTE); setBaseline(EMPTY_NOTE); setTagInput(''); setVersions([]);
    setNotice('Loading the requested private note…'); setError('');
    void base44.entities.Note.get(focusId).then(note => {
      if (cancelled || ownerId !== ownerRef.current || epoch !== selectionEpochRef.current) return;
      if (note?.id !== focusId) throw new Error('Requested note unavailable.');
      setNotes(current => current.some(item => item.id === note.id) ? current : [note, ...current]);
      setNotice(''); void chooseNoteRef.current(note);
    }).catch(() => {
      if (cancelled || ownerId !== ownerRef.current || epoch !== selectionEpochRef.current) return;
      focusedNoteRef.current = ''; setNotice(''); setError('The requested private note could not be loaded. Check access and retry.');
    });
    return () => { cancelled = true; if (focusedNoteRef.current === focusId) focusedNoteRef.current = ''; };
    // Owner, exact target and workspace reload drive requests; typing cannot cancel retrieval.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId, loading, user?.id]);

  const createDraft = () => {
    if (dirty && !window.confirm('Discard unsaved changes?')) return;
    if (dirty) {
      try { window.sessionStorage.removeItem(sessionDraftKey(ownerRef.current, selected?.id || null)); } catch { /* Browser storage can be unavailable. */ }
    }
    selectionEpochRef.current += 1;
    setSelected(null);
    setEditor(EMPTY_NOTE);
    setBaseline(EMPTY_NOTE);
    setTagInput('');
    setSearchInput('');
    setActiveSearch('');
    setActiveTag('');
    setVersions([]);
    setVersionError('');
    setError('');
    setNotice('New note draft. Save it to keep it in your workspace.');
  };

  const runSearch = async (event) => {
    event.preventDefault();
    const ownerId = ownerRef.current;
    if (!ownerId) return;
    const query = searchInput.trim();
    setError('');
    setLoading(true);
    try {
      const results = query
        ? await base44.entities.Note.search(query, 100)
        : await base44.entities.Note.list('-updated_date', 1000);
      if (ownerId !== ownerRef.current) return;
      setNotes(results);
      setActiveSearch(query);
      setActiveTag('');
    } catch (searchError) {
      if (ownerId === ownerRef.current) setError(searchError?.message || 'Search could not be completed. Retry in a moment.');
    } finally {
      if (ownerId === ownerRef.current) setLoading(false);
    }
  };

  const clearSearch = () => {
    setSearchInput('');
    setActiveSearch('');
    setActiveTag('');
    void loadWorkspace();
  };

  const saveNote = async (event, automatic = false) => {
    event?.preventDefault();
    const ownerId = ownerRef.current;
    if (!ownerId || savingRef.current) return;
    const targetId = selected?.id || null;
    const targetEpoch = selectionEpochRef.current;
    const savedEditor = editor;
    const savedTags = tagInput;
    savingRef.current = true;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = normalizeNote({ ...editor, tags: tagInput });
      const project = payload.project_id ? projectById.get(payload.project_id) : null;
      const projectTitle = project?.title || (payload.project_id === selected?.project_id ? selected?.project_title : '') || '';
      const savePayload = { ...payload, project_title: projectTitle };
      const hadFilter = Boolean(activeSearch || activeTag);
      const saved = targetId
        ? await base44.entities.Note.updateIfUnchanged(targetId, savePayload, selected.updated_date, ownerId)
        : await base44.entities.Note.create(savePayload, ownerId);
      if (ownerId !== ownerRef.current) return;
      setNotes(current => [saved, ...current.filter(note => note.id !== saved.id)].sort((a, b) => String(b.updated_date).localeCompare(String(a.updated_date))));
      const sameTarget = selectedRef.current?.id === targetId && selectionEpochRef.current === targetEpoch;
      if (sameTarget) {
        const newerEditsExist = !sameNote(editorRef.current, savedEditor) || tagInputRef.current !== savedTags;
        if (!newerEditsExist) {
          try {
            window.sessionStorage.removeItem(sessionDraftKey(ownerId, targetId));
            window.sessionStorage.removeItem(sessionDraftKey(ownerId, saved.id));
          } catch { /* Browser storage can be unavailable. */ }
        }
        setSelected(saved);
        setBaseline(editorValue(saved));
        if (!newerEditsExist) {
          setEditor(editorValue(saved));
          setTagInput((saved.tags || []).join(', '));
        }
        setSearchInput('');
        setActiveSearch('');
        setActiveTag('');
        setNotice(newerEditsExist
          ? 'Saved. Newer edits remain in the editor and are being saved next.'
          : `${automatic ? 'Auto-saved' : 'Saved'}. Version history updates when note content changes.`);
        if (targetId) await loadVersions(saved.id, ownerId);
        if (hadFilter) void loadWorkspace(ownerId);
      } else {
        try { window.sessionStorage.removeItem(sessionDraftKey(ownerId, targetId)); } catch { /* Browser storage can be unavailable. */ }
      }
    } catch (saveError) {
      if (ownerId !== ownerRef.current) return;
      const message = saveError?.code === 'ENTITY_CONFLICT'
        ? 'This note changed in another tab. Reload the latest version before saving.'
        : saveError?.message || 'The note could not be saved. Your draft is still here.';
      setError(message);
      if (automatic) setNotice('Your draft remains in this tab. Retry Save when the connection is ready.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const prepareCsvImport = async (file) => {
    if (!file) return;
    setImportError('');
    setImportNotice('');
    setImportedNotes([]);
    try {
      const parsed = parseSmartImportCsv(await file.text());
      const byName = name => parsed.headers.find(header => header.toLowerCase() === name);
      const mapping = {
        title: byName('title') || parsed.headers[0],
        content: byName('content') || byName('body') || byName('text') || '',
        tags: byName('tags') || '',
      };
      setImportPreview({ ...parsed, mapping, projectId: '', preview: [] });
      setImportError(mapping.content ? '' : 'Choose a content column to preview imported notes.');
    } catch (failure) {
      setImportPreview(null);
      setImportError(failure?.message || 'This CSV could not be previewed.');
    } finally {
      if (importFileRef.current) importFileRef.current.value = '';
    }
  };

  const refreshImportPreview = (next) => {
    try {
      const preview = mapSmartImportNotes(next, notes);
      setImportPreview({ ...next, preview });
      setImportError('');
    } catch (failure) {
      setImportPreview({ ...next, preview: [] });
      setImportError(failure.message || 'Correct the column mapping.');
    }
  };

  const applyCsvImport = async () => {
    const ownerId = ownerRef.current;
    if (!ownerId || !importPreview || importBusy) return;
    let candidates;
    try {
      candidates = mapSmartImportNotes(importPreview, notes);
    } catch (failure) {
      setImportError(failure.message);
      return;
    }
    const ready = candidates.filter(row => !row.errors.length);
    if (!ready.length) { setImportError('There are no valid new notes to import.'); return; }
    if (!window.confirm(`Create ${ready.length} new private note${ready.length === 1 ? '' : 's'}? Existing notes will not be overwritten.`)) return;
    setImportBusy(true);
    setImportError('');
    const saved = [];
    const projectTitle = importPreview.projectId ? projectById.get(importPreview.projectId)?.title || '' : '';
    try {
      for (const row of ready) {
        if (ownerId !== ownerRef.current) throw new Error('The signed-in account changed during import.');
        const note = await base44.entities.Note.create({
          title: row.title, content: row.content, tags: row.tags,
          project_id: row.project_id, project_title: projectTitle,
        }, ownerId);
        saved.push(note);
      }
      if (ownerId !== ownerRef.current) return;
      setNotes(current => [...saved, ...current.filter(note => !saved.some(item => item.id === note.id))]);
      const savedWithImportVersion = saved.map(note => ({ ...note, _imported_at_updated_date: note.updated_date }));
      setImportedNotes(savedWithImportVersion);
      try {
        window.sessionStorage.setItem(smartImportHistoryKey(ownerId), JSON.stringify(savedWithImportVersion.map(note => ({ id: note.id, updated_date: note.updated_date }))));
      } catch { /* Saved notes remain authoritative when session storage is unavailable. */ }
      setImportPreview(null);
      setImportNotice(`Imported ${saved.length} private note${saved.length === 1 ? '' : 's'}.`);
      if (saved.length !== ready.length) setImportError('Import stopped before every row was saved. Successfully saved notes are listed for review below.');
    } catch (failure) {
      if (ownerId === ownerRef.current) {
        setNotes(current => [...saved, ...current.filter(note => !saved.some(item => item.id === note.id))]);
        const savedWithImportVersion = saved.map(note => ({ ...note, _imported_at_updated_date: note.updated_date }));
        setImportedNotes(savedWithImportVersion);
        setImportPreview(null);
        try {
          window.sessionStorage.setItem(smartImportHistoryKey(ownerId), JSON.stringify(savedWithImportVersion.map(note => ({ id: note.id, updated_date: note.updated_date }))));
        } catch { /* Saved notes remain authoritative when session storage is unavailable. */ }
        await loadWorkspace(ownerId);
        setImportError(`${failure?.message || 'Import stopped.'} ${saved.length} note${saved.length === 1 ? ' was' : 's were'} saved successfully; review before retrying.`);
      }
    } finally {
      if (ownerId === ownerRef.current) setImportBusy(false);
    }
  };

  const rollbackCsvImport = async () => {
    const ownerId = ownerRef.current;
    if (!ownerId || !importedNotes.length || importBusy) return;
    if (!window.confirm(`Delete up to ${importedNotes.length} unchanged notes created by this import? Notes edited since import will be kept.`)) return;
    setImportBusy(true);
    setImportError('');
    try {
      const removedIds = [];
      for (const note of importedNotes) {
        if (ownerId !== ownerRef.current) return;
        try {
          await base44.entities.Note.deleteIfUnchanged(
            note.id, note._imported_at_updated_date ?? note.updated_date, ownerId,
          );
          removedIds.push(note.id);
        } catch (failure) {
          if (!['ENTITY_CONFLICT', 'ENTITY_NOT_FOUND'].includes(failure?.code)) throw failure;
        }
      }
      if (ownerId !== ownerRef.current) return;
      const removed = new Set(removedIds);
      setNotes(currentNotes => currentNotes.filter(note => !removed.has(note.id)));
      setImportedNotes(items => items.filter(note => !removed.has(note.id)));
      try {
        window.sessionStorage.setItem(smartImportHistoryKey(ownerId), JSON.stringify(importedNotes.filter(note => !removed.has(note.id)).map(note => ({ id: note.id, updated_date: note._imported_at_updated_date ?? note.updated_date }))));
      } catch { /* Saved notes remain authoritative when session storage is unavailable. */ }
      setImportNotice(`Removed ${removedIds.length} unchanged note${removedIds.length === 1 ? '' : 's'}. Edited or inaccessible notes were preserved.`);
    } catch (failure) {
      if (ownerId === ownerRef.current) setImportError(failure?.message || 'Rollback could not be completed. Review your notes before retrying.');
    } finally {
      if (ownerId === ownerRef.current) setImportBusy(false);
    }
  };

  saveNoteRef.current = saveNote;

  useEffect(() => {
    const ownerId = ownerRef.current;
    if (!ownerId || !dirty) return undefined;
    try {
      window.sessionStorage.setItem(sessionDraftKey(ownerId, selected?.id || null), JSON.stringify({
        version: 1,
        editor,
        tagInput,
        savedAt: Date.now(),
      }));
    } catch { /* Keep the draft in the editor if browser storage is unavailable. */ }
    if (!editor.title.trim()) return undefined;
    const timer = window.setTimeout(() => {
      void saveNoteRef.current?.(null, true);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [dirty, editor, tagInput, selected?.id, selected?.updated_date, user?.id]);

  const deleteNote = async () => {
    if (!selected || !window.confirm('Delete this note and its version history?')) return;
    const ownerId = ownerRef.current;
    if (!ownerId) return;
    setError('');
    try {
      await base44.entities.Note.delete(selected.id, ownerId);
      if (ownerId !== ownerRef.current) return;
      setNotes(current => current.filter(note => note.id !== selected.id));
      setSelected(null);
      setEditor(EMPTY_NOTE);
      setBaseline(EMPTY_NOTE);
      setVersions([]);
      setNotice('Note deleted.');
    } catch (deleteError) {
      if (ownerId === ownerRef.current) setError(deleteError?.message || 'The note could not be deleted. Retry in a moment.');
    }
  };

  const exportNote = () => {
    const project = projectById.get(editor.project_id);
    const markdown = noteToMarkdown({ ...editor, project_title: project?.title || selected?.project_title, updated_date: selected?.updated_date });
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = safeFilename(editor.title);
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const restoreVersion = (version) => {
    if (dirty && !window.confirm('Replace the current draft with this saved version?')) return;
    const snapshot = version.snapshot || {};
    const next = editorValue(snapshot);
    setEditor(next);
    setTagInput(next.tags.join(', '));
    setNotice(`Version ${version.version} loaded as a draft. Save to restore it as the current note.`);
  };

  return (
    <div className="eylo-page max-w-7xl">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eylo-eyebrow">Personal workspace</p>
          <h1 className="eylo-page-heading">Notes</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Private notes with project links, tags, full-text search and recoverable versions.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={importFileRef} type="file" accept=".csv,text/csv" className="sr-only"
            aria-label="Choose a notes CSV file" onChange={event => void prepareCsvImport(event.target.files?.[0])} />
          <button type="button" onClick={() => importFileRef.current?.click()} disabled={importBusy}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-50">
            <FileUp size={16} aria-hidden="true" /> Import CSV
          </button>
          <button type="button" onClick={createDraft} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
            <FilePlus2 size={16} aria-hidden="true" /> New note
          </button>
        </div>
      </header>

      {(importPreview || importError || importNotice || importedNotes.length > 0) && (
        <section aria-label="Smart CSV import" className="mb-5 space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="font-semibold">Import notes from CSV</h2>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">Preview column mappings before saving. Imports create new private notes and skip duplicate content; they never overwrite an existing note.</p></div>
            {importPreview && <button type="button" className="min-h-10 rounded-lg border border-border px-3 text-sm"
              disabled={importBusy} onClick={() => { setImportPreview(null); setImportError(''); }}>Discard preview</button>}
          </div>
          {importError && <p role="alert" className="text-sm text-destructive">{importError}</p>}
          {importNotice && <p role="status" className="text-sm text-muted-foreground">{importNotice}</p>}
          {importPreview && <>
            <div className="grid gap-3 sm:grid-cols-4">
              {['title', 'content', 'tags'].map(field => (
                <label key={field} className="block text-xs font-medium capitalize">{field} column{field === 'tags' ? ' (optional)' : ''}
                  <select value={importPreview.mapping[field]} disabled={importBusy}
                    onChange={event => refreshImportPreview({ ...importPreview, mapping: { ...importPreview.mapping, [field]: event.target.value } })}
                    className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-2 text-sm">
                    {field === 'tags' && <option value="">No tags</option>}
                    {field !== 'tags' && <option value="">Choose column</option>}
                    {importPreview.headers.map(header => <option key={header} value={header}>{header}</option>)}
                  </select>
                </label>
              ))}
              <label className="block text-xs font-medium">Link to project (optional)
                <select value={importPreview.projectId} disabled={importBusy}
                  onChange={event => refreshImportPreview({ ...importPreview, projectId: event.target.value })}
                  className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-2 text-sm">
                  <option value="">No project</option>
                  {projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}
                </select>
              </label>
            </div>
            {importPreview.preview.length > 0 && <>
              <p className="text-xs">{importPreview.preview.filter(row => !row.errors.length).length} ready · {importPreview.preview.filter(row => row.errors.length).length} skipped · showing up to 10 of {importPreview.preview.length}</p>
              <ol className="max-h-56 space-y-1 overflow-y-auto rounded-lg bg-secondary/30 p-3 text-xs">
                {importPreview.preview.slice(0, 10).map(row => <li key={row.rowNumber} className="border-b border-border/60 py-2">
                  <span className="font-medium">Row {row.rowNumber}: {row.title || 'Untitled'}</span>
                  {row.errors.length > 0 && <span className="ml-2 text-destructive">{row.errors.join(' ')}</span>}
                  <p className="mt-1 line-clamp-2 text-muted-foreground">{row.content}</p>
                </li>)}
              </ol>
            </>}
            <button type="button" disabled={importBusy || !importPreview.preview.some(row => !row.errors.length)}
              onClick={() => void applyCsvImport()} className="min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {importBusy ? 'Importing…' : 'Create ready notes'}
            </button>
          </>}
          {importedNotes.length > 0 && <button type="button" disabled={importBusy} onClick={() => void rollbackCsvImport()}
            className="min-h-10 rounded-lg border border-destructive/40 px-3 text-sm text-destructive disabled:opacity-50">
            Roll back unchanged imported notes
          </button>}
          {importedNotes.length > 0 && <button type="button" disabled={importBusy} onClick={() => {
            try { window.sessionStorage.removeItem(smartImportHistoryKey(ownerRef.current)); } catch { /* This only clears local recovery metadata. */ }
            setImportedNotes([]);
            setImportNotice('Cleared this tab’s import recovery list. Saved notes were not changed.');
          }} className="ml-2 min-h-10 rounded-lg border border-border px-3 text-sm disabled:opacity-50">
            Clear import history
          </button>}
        </section>
      )}

      <form onSubmit={runSearch} className="mb-5 flex max-w-2xl gap-2">
        <label htmlFor="note-search" className="sr-only">Search notes</label>
        <div className="relative flex-1">
          <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input id="note-search" value={searchInput} onChange={event => setSearchInput(event.target.value)} maxLength={200} placeholder="Search note titles and content…" className="min-h-10 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm" />
        </div>
        <button type="submit" className="min-h-10 rounded-lg border border-border px-4 text-sm font-medium hover:bg-secondary">Search</button>
      </form>

      {activeSearch && <p className="mb-3 text-xs text-muted-foreground">Full-text results for “{activeSearch}” · <button type="button" onClick={clearSearch} className="underline">Clear search</button></p>}
      {error && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"><span>{error}</span><button type="button" onClick={() => void loadWorkspace()} className="font-semibold underline">Retry</button></div>}
      {notice && <p role="status" className="mb-4 text-sm text-muted-foreground">{notice}</p>}

      <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="rounded-xl border border-border bg-card p-3" aria-label="Your notes">
          <div className="flex items-center justify-between px-2 pb-3">
            <h2 className="text-sm font-semibold">Your notes</h2>
            <span className="text-xs text-muted-foreground">{visibleNotes.length}</span>
          </div>
          {availableTags.length > 0 && <div className="mb-3 flex flex-wrap gap-1.5 border-b border-border px-2 pb-3">
            <button type="button" onClick={() => setActiveTag('')} aria-pressed={!activeTag} className={`rounded-full border px-2 py-1 text-[11px] ${!activeTag ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>All tags</button>
            {availableTags.map(tag => <button type="button" key={tag} onClick={() => setActiveTag(activeTag === tag ? '' : tag)} aria-pressed={activeTag === tag} className={`rounded-full border px-2 py-1 text-[11px] ${activeTag === tag ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>{tag}</button>)}
          </div>}
          {loading ? <p role="status" className="px-2 py-5 text-sm text-muted-foreground">Loading notes…</p>
            : visibleNotes.length ? <ul className="space-y-1">{visibleNotes.map(note => <li key={note.id}>
              <button type="button" onClick={() => void chooseNote(note)} aria-current={selected?.id === note.id ? 'page' : undefined} className={`w-full rounded-lg px-3 py-2.5 text-left ${selected?.id === note.id ? 'bg-secondary' : 'hover:bg-secondary/60'}`}>
                <span className="block truncate text-sm font-medium">{note.title || 'Untitled note'}</span>
                <span className="mt-1 block truncate text-xs text-muted-foreground">{note.content || 'No content yet'}</span>
                <span className="mt-1 block text-[10px] text-muted-foreground">{displayDate(note.updated_date)}</span>
              </button>
            </li>)}</ul>
              : <p className="px-2 py-5 text-sm text-muted-foreground">{activeSearch ? 'No notes matched this search.' : activeTag ? 'No notes use this tag.' : 'Your saved notes will appear here.'}</p>}
        </aside>

        <section className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-6" aria-label="Note editor">
          <form onSubmit={saveNote}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">{selected ? `Version ${selected.version || 1}` : 'Unsaved note'}{dirty ? ' · Unsaved changes' : ''}</span>
              <div className="flex flex-wrap gap-2">
                {selected && <button type="button" onClick={exportNote} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs hover:bg-secondary"><Download size={14} aria-hidden="true" /> Export Markdown</button>}
                {selected && <button type="button" onClick={() => void deleteNote()} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-destructive/30 px-3 text-xs text-destructive hover:bg-destructive/5"><Trash2 size={14} aria-hidden="true" /> Delete</button>}
                <button type="submit" disabled={saving || (!dirty && Boolean(selected))} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"><Save size={14} aria-hidden="true" />{saving ? 'Saving…' : 'Save note'}</button>
              </div>
            </div>
            <label htmlFor="note-title" className="sr-only">Note title</label>
            <input id="note-title" required maxLength={200} value={editor.title} onChange={event => setEditor(current => ({ ...current, title: event.target.value }))} placeholder="Untitled note" className="mb-3 min-h-12 w-full border-0 bg-transparent text-2xl font-semibold outline-none placeholder:text-muted-foreground/60" />
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-muted-foreground"><span className="mb-1.5 flex items-center gap-1.5"><Tag size={13} aria-hidden="true" /> Tags, comma separated</span>
                <input value={tagInput} onChange={event => setTagInput(event.target.value)} maxLength={1300} placeholder="methods, grant, reading" className="min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground" />
              </label>
              <label className="block text-xs font-medium text-muted-foreground"><span className="mb-1.5 flex items-center gap-1.5"><Link2 size={13} aria-hidden="true" /> Link to a project</span>
                <select value={editor.project_id} onChange={event => setEditor(current => ({ ...current, project_id: event.target.value }))} className="min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground">
                  <option value="">No project</option>
                  {projects.map(project => <option key={project.id} value={project.id}>{project.title || 'Untitled project'}</option>)}
                </select>
              </label>
            </div>
            <label htmlFor="note-content" className="sr-only">Note content</label>
            <textarea id="note-content" maxLength={100000} rows={18} value={editor.content} onChange={event => setEditor(current => ({ ...current, content: event.target.value }))} placeholder="Write your note…" className="min-h-[48vh] w-full resize-y rounded-lg border border-border bg-background p-4 text-sm leading-6 text-foreground outline-none focus:ring-2 focus:ring-primary/30" />
            <div className="mt-2 flex justify-between text-[11px] text-muted-foreground"><span>Private to your account · Saved notes are versioned</span><span>{editor.content.length.toLocaleString()} / 100,000</span></div>
          </form>

          {selected && <section className="mt-7 border-t border-border pt-5" aria-labelledby="note-history-heading">
            <h2 id="note-history-heading" className="mb-3 flex items-center gap-2 text-sm font-semibold"><History size={15} aria-hidden="true" /> Version history</h2>
            {versionError && <p role="status" className="mb-3 text-xs text-muted-foreground">{versionError}</p>}
            {!versionError && versions.length === 0 ? <p className="text-xs text-muted-foreground">Older versions appear here after the note changes.</p> : <ul className="space-y-2">{versions.map(version => <li key={version.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
              <span className="text-xs text-muted-foreground">Version {version.version} · {displayDate(version.created_date)}</span>
              <button type="button" onClick={() => restoreVersion(version)} className="text-xs font-medium text-primary underline">Load as draft</button>
            </li>)}</ul>}
          </section>}
        </section>
      </div>
    </div>
  );
}


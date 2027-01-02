import PortableNotesExport from '@/components/notes/PortableNotesExport.jsx';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FilePlus2, History, Link2, Save, Search, Tag, Trash2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { normalizeNote, noteMatchesTag, noteToMarkdown, sameNoteSelection, parseNoteRecovery, canAutoSaveNote, verifyNoteSaveReceipt, verifyNoteVersionHistory } from '@/lib/notes-domain.mjs';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { useWorkspaceSyncRefresh } from '@/lib/use-workspace-sync-refresh';
import SearchAllLink from '@/components/search/SearchAllLink';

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

function readSessionDraft(ownerId, noteId) {
  if (!ownerId) return null;
  try {
    const raw = window.sessionStorage.getItem(sessionDraftKey(ownerId, noteId));
    if (!raw) return null;
    return parseNoteRecovery(JSON.parse(raw));
  } catch {
    return null;
  }
}

export default function Notes() {
  const { user } = useAuth();
  if (!user?.id) return <div className="eylo-page">Sign in to open your private notes.</div>;
  return <OwnedNotes key={user.id} user={user} />;
}

function OwnedNotes({ user }) {
  const location = useLocation();
  const { search: locationSearch } = location;
  const navigate = useNavigate();
  const newDraftRequested = new URLSearchParams(locationSearch).get('new') === '1';
  const focusId = new URLSearchParams(locationSearch).get('focus') || '';
  const ownerRef = useRef(user?.id || null);
  const saveNoteRef = useRef(null);
  const savingRef = useRef(/** @type {object | false} */ (false));
  const selectionEpochRef = useRef(0);
  const listEpochRef = useRef(0);
  const historyEpochRef = useRef(0);
  const queryRef = useRef('');
  const focusedNoteRef = useRef('');
  const focusLoadingRef = useRef(false);
  const [focusLoading, setFocusLoading] = useState(false);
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
  const [savePaused, setSavePaused] = useState(false);
  const pauseRef = useRef(false);
  const pauseSaving = next => { pauseRef.current = next; setSavePaused(next); };
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [versionError, setVersionError] = useState('');
  const editorRef = useRef(editor);
  const tagInputRef = useRef(tagInput);
  const selectedRef = useRef(selected);
  editorRef.current = editor;
  tagInputRef.current = tagInput;
  selectedRef.current = selected;
  const dirty = !sameNote(editor, baseline) || tagInput.trim() !== baseline.tags.join(', ');

  useWorkspaceSyncRefresh(user?.id, ['notes', 'projects'], () => {
    if (dirty || saving || savingRef.current) {
      pauseSaving(true);
      setNotice('Workspace data changed in another tab. Your unsaved note remains here. Auto-save is paused. Review the latest saved note before saving.');
      return;
    }
    void loadWorkspace(ownerRef.current);
  });

  const projectById = useMemo(() => new Map(projects.map(project => [project.id, project])), [projects]);
  const availableTags = useMemo(() => [...new Set(notes.flatMap(note => Array.isArray(note.tags) ? note.tags : []))].sort((a, b) => a.localeCompare(b)), [notes]);
  const visibleNotes = useMemo(() => notes.filter(note => noteMatchesTag(note, activeTag)), [notes, activeTag]);

  const loadWorkspace = async (ownerId = ownerRef.current) => {
    if (!ownerId || ownerId !== ownerRef.current) return;
    const epoch = ++listEpochRef.current;
    const query = queryRef.current;
    setLoading(true);
    setError('');
    const [noteResult, projectResult] = await Promise.allSettled([
      query ? base44.entities.Note.search(query, 100, ownerId) : base44.entities.Note.list('-updated_date', 1000, ownerId),
      base44.entities.Project.list('-updated_date', 1000, ownerId),
    ]);
    if (ownerId !== ownerRef.current || epoch !== listEpochRef.current) return;
    if (noteResult.status === 'fulfilled') { setNotes(noteResult.value); setActiveSearch(query); }
    else setError('Your notes could not be loaded. Check your connection and retry.');
    if (projectResult.status === 'fulfilled') setProjects(projectResult.value);
    else setNotice('Projects could not be loaded. You can still create and edit notes without a project link.');
    setLoading(false);
  };

  useEffect(() => {
    selectionEpochRef.current += 1;
    listEpochRef.current += 1;
    queryRef.current = '';
    savingRef.current = false;
    setSaving(false);
    pauseSaving(false);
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
    if (user?.id) {
      const recovered = readSessionDraft(user.id, null);
      if (recovered && !new URLSearchParams(window.location.search).get('focus')) {
        setEditor(recovered.editor);
        setTagInput(recovered.tagInput);
        pauseSaving(true);
        setNotice('Recovered a local draft. Review it and check whether an earlier save already exists before saving manually.');
      }
      void loadWorkspace(user.id);
    }
    else setLoading(false);
    return () => {
      ownerRef.current = null;
      selectionEpochRef.current += 1;
      listEpochRef.current += 1;
      savingRef.current = false;
    };
  }, [user?.id]);

  const loadVersions = async (noteId, ownerId = ownerRef.current) => {
    const epoch = selectionEpochRef.current;
    const historyEpoch = ++historyEpochRef.current;
    const stillCurrent = () => ownerId === ownerRef.current && epoch === selectionEpochRef.current && historyEpoch === historyEpochRef.current;
    setVersionError('');
    try {
      const result = await base44.entities.Note.versions(noteId, 50, ownerId);
      if (stillCurrent()) setVersions(verifyNoteVersionHistory(result, noteId, ownerId));
    } catch {
      if (stillCurrent()) {
        setVersions([]);
        setVersionError('Version history is unavailable. Your current note remains editable.');
      }
    }
  };

  const chooseNote = async (note) => {
    if (savingRef.current || focusLoadingRef.current) return;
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
    pauseSaving(Boolean(recovered));
    setNotice(recovered ? 'Recovered this note’s unsynced browser-tab draft. Review the saved version before saving manually.' : '');
    setVersions([]);
    if (note) await loadVersions(note.id);
  };
  useEffect(() => {
    if (newDraftRequested || !focusId) {
      focusedNoteRef.current = '';
      setFocusLoading(false);
      return;
    }
    if (loading || saving || savingRef.current || !user?.id || focusedNoteRef.current === focusId) {
      setFocusLoading(false);
      return;
    }
    if (dirty && !window.confirm('Discard unsaved changes to open the requested note?')) {
      focusedNoteRef.current = focusId;
      return;
    }
    if (dirty) {
      try { window.sessionStorage.removeItem(sessionDraftKey(ownerRef.current, selected?.id || null)); } catch { /* Optional recovery storage. */ }
    }
    const ownerId = ownerRef.current, epoch = ++selectionEpochRef.current;
    let cancelled = false;
    focusLoadingRef.current = true;
    setFocusLoading(true);
    pauseSaving(false);
    setSelected(null); setEditor(EMPTY_NOTE); setBaseline(EMPTY_NOTE); setTagInput(''); setVersions([]);
    setNotice('Loading the requested private note…'); setError(''); setVersionError('');
    void base44.entities.Note.get(focusId, ownerId).then(note => {
      if (cancelled || ownerId !== ownerRef.current || epoch !== selectionEpochRef.current) return;
      if (note?.id !== focusId || note.user_id !== ownerId || !Number.isFinite(Date.parse(note.updated_date))) throw new Error('Requested note unavailable.');
      focusedNoteRef.current = focusId;
      const next = editorValue(note);
      const recovered = readSessionDraft(ownerId, note.id);
      setNotes(current => [note, ...current.filter(item => item.id !== note.id)]);
      setSelected(note); setEditor(recovered?.editor || next); setBaseline(next);
      setTagInput(recovered?.tagInput ?? next.tags.join(', '));
      pauseSaving(Boolean(recovered));
      setNotice(recovered ? 'Recovered this note’s unsynced browser-tab draft. Review the saved version before saving manually.' : 'Opened the requested note.');
      void loadVersions(note.id, ownerId);
    }).catch(() => {
      if (cancelled || ownerId !== ownerRef.current || epoch !== selectionEpochRef.current) return;
      focusedNoteRef.current = focusId;
      setNotice(''); setError('The requested private note could not be loaded. Check access and retry.');
    }).finally(() => {
      if (!cancelled && ownerId === ownerRef.current && epoch === selectionEpochRef.current) {
        focusLoadingRef.current = false;
        setFocusLoading(false);
      }
    });
    return () => { cancelled = true; focusLoadingRef.current = false; };
    // Owner, exact target and workspace reload drive requests; typing cannot cancel retrieval.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId, loading, saving, user?.id, newDraftRequested]);

  const createDraft = () => {
    if (savingRef.current || focusLoadingRef.current) return;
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
    pauseSaving(false);
    setNotice('New note draft. Save it explicitly to create the note; later edits can auto-save.');
  };

  const createDraftRef = useRef(createDraft);
  createDraftRef.current = createDraft;
  useEffect(() => {
    if (!newDraftRequested || loading || saving || savingRef.current || !user?.id) return;
    // The existing draft action owns confirmation and browser recovery cleanup.
    createDraftRef.current();
    const next = new URLSearchParams(locationSearch);
    const forProject = next.get('project_id') || '';
    // Only a project this account loaded can be preselected, and never over text already written.
    if (projectById.has(forProject)) setEditor(current => (current.title || current.content ? current : { ...current, project_id: forProject }));
    next.delete('project_id');
    next.delete('new');
    next.delete('focus');
    navigate({ pathname: location.pathname, search: next.toString() ? '?' + next.toString() : '', hash: location.hash }, { replace: true });
  }, [newDraftRequested, loading, saving, user?.id, projectById, locationSearch, location.pathname, location.hash, navigate]);

  const runSearch = async (event) => {
    event.preventDefault();
    const ownerId = ownerRef.current;
    if (!ownerId) return;
    const query = searchInput.trim();
    const epoch = ++listEpochRef.current;
    queryRef.current = query;
    setError('');
    setLoading(true);
    try {
      const results = query
        ? await base44.entities.Note.search(query, 100, ownerId)
        : await base44.entities.Note.list('-updated_date', 1000, ownerId);
      if (ownerId !== ownerRef.current || epoch !== listEpochRef.current) return;
      setNotes(results);
      setActiveSearch(query);
      setActiveTag('');
    } catch (searchError) {
      if (ownerId === ownerRef.current && epoch === listEpochRef.current) setError(searchError?.message || 'Search could not be completed. Retry in a moment.');
    } finally {
      if (ownerId === ownerRef.current && epoch === listEpochRef.current) setLoading(false);
    }
  };

  const clearSearch = () => {
    queryRef.current = '';
    setSearchInput('');
    setActiveSearch('');
    setActiveTag('');
    void loadWorkspace();
  };

  const saveNote = async (event, automatic = false) => {
    event?.preventDefault();
    const ownerId = ownerRef.current;
    if (!ownerId || savingRef.current || focusLoadingRef.current || (automatic && (!selected?.id || pauseRef.current))) return;
    if (pauseRef.current && !window.confirm('Have you reviewed the saved note or checked for an earlier successful save? Saving may create a new note or version.')) return;
    const targetId = selected?.id || null;
    const targetEpoch = selectionEpochRef.current;
    const savedEditor = editor;
    const savedTags = tagInput;
    const operation = {};
    savingRef.current = operation;
    setSaving(true);
    setError('');
    setNotice('');
    let dispatched = false;
    try {
      const payload = normalizeNote({ ...editor, tags: tagInput });
      const project = payload.project_id ? projectById.get(payload.project_id) : null;
      const projectTitle = project?.title || (payload.project_id === selected?.project_id ? selected?.project_title : '') || '';
      const savePayload = { ...payload, project_title: projectTitle };
      const hadFilter = Boolean(activeSearch || activeTag || queryRef.current);
      dispatched = true;
      // Preserve ambiguity if this tab is closed or the response is lost.
      try { window.sessionStorage.setItem(sessionDraftKey(ownerId, targetId), JSON.stringify({ version: 1, editor: savedEditor, tagInput: savedTags, uncertain: true })); } catch { /* Optional recovery storage. */ }
      const saved = targetId
        ? await base44.entities.Note.updateIfUnchanged(targetId, savePayload, selected.updated_date, ownerId)
        : await base44.entities.Note.create(savePayload, ownerId);
      if (ownerId !== ownerRef.current || savingRef.current !== operation) return;
      verifyNoteSaveReceipt(saved, savePayload, targetId, ownerId);
      setNotes(current => [saved, ...current.filter(note => note.id !== saved.id)].sort((a, b) => String(b.updated_date).localeCompare(String(a.updated_date))));
      const sameTarget = sameNoteSelection(selectedRef.current, targetId, selectionEpochRef.current, targetEpoch);
      if (sameTarget) {
        const newerEditsExist = !sameNote(editorRef.current, savedEditor) || tagInputRef.current !== savedTags;
        if (!newerEditsExist) {
          try {
            window.sessionStorage.removeItem(sessionDraftKey(ownerId, targetId));
            window.sessionStorage.removeItem(sessionDraftKey(ownerId, saved.id));
          } catch { /* Browser storage can be unavailable. */ }
        }
        if (!targetId && newerEditsExist) {
          // Move recovery to the created record before dropping the new-note slot.
          try {
            window.sessionStorage.setItem(sessionDraftKey(ownerId, saved.id), JSON.stringify({
              version: 1, editor: editorRef.current, tagInput: tagInputRef.current, savedAt: Date.now(),
            }));
            window.sessionStorage.removeItem(sessionDraftKey(ownerId, null));
          } catch { /* Retain the current editor if browser storage is unavailable. */ }
        }
        setSelected(saved);
        setBaseline(editorValue(saved));
        pauseSaving(false);
        if (!newerEditsExist) {
          setEditor(editorValue(saved));
          setTagInput((saved.tags || []).join(', '));
        }
        queryRef.current = '';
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
      if (dispatched) {
        pauseSaving(true);
        setNotice('Auto-save is paused. The previous save may already exist. Review the saved note before retrying; your draft remains here.');
      } else if (automatic) {
        pauseSaving(true);
        setNotice('Auto-save is paused because the draft could not be validated. Correct it and save manually.');
      }
    } finally {
      if (savingRef.current === operation) { savingRef.current = false; setSaving(false); }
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
        uncertain: pauseRef.current || Boolean(savingRef.current),
      }));
    } catch { /* Keep the draft in the editor if browser storage is unavailable. */ }
    if (!canAutoSaveNote({ noteId: selected?.id, dirty, paused: savePaused, saving, title: editor.title })) return undefined;
    const timer = window.setTimeout(() => {
      void saveNoteRef.current?.(null, true);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [dirty, editor, tagInput, selected?.id, selected?.updated_date, user?.id, savePaused, saving]);

  const reviewLatest = async () => {
    const ownerId = ownerRef.current;
    const targetId = selected?.id;
    const epoch = selectionEpochRef.current;
    if (!ownerId || !targetId || savingRef.current || !pauseRef.current) return;
    const operation = {};
    savingRef.current = operation;
    setSaving(true);
    try {
      const latest = await base44.entities.Note.get(targetId, ownerId);
      if (ownerId !== ownerRef.current || savingRef.current !== operation || epoch !== selectionEpochRef.current) return;
      if (latest?.id !== targetId || latest.user_id !== ownerId || !Number.isFinite(Date.parse(latest.updated_date))) throw new Error('Latest note could not be verified.');
      setSelected(latest);
      setBaseline(editorValue(latest));
      setNotes(current => [latest, ...current.filter(note => note.id !== targetId)]);
      setError('');
      setNotice('Latest saved note loaded for comparison. Your draft is retained. Save manually only after reviewing both versions.');
      await loadVersions(targetId, ownerId);
    } catch {
      if (ownerId === ownerRef.current && savingRef.current === operation) setError('Latest saved note could not be loaded. Your draft is retained.');
    } finally { if (savingRef.current === operation) { savingRef.current = false; setSaving(false); } }
  };

  const deleteNote = async () => {
    if (savingRef.current || !selected || !window.confirm('Delete this note and its version history?')) return;
    const ownerId = ownerRef.current;
    if (!ownerId) return;
    const operation = {};
    savingRef.current = operation; setSaving(true); setError('');
    const epoch = selectionEpochRef.current;
    try {
      const receipt = await base44.entities.Note.delete(selected.id, ownerId);
      if (ownerId !== ownerRef.current || savingRef.current !== operation) return;
      if (receipt?.id !== selected.id) throw new Error('Note deletion could not be confirmed.');
      setNotes(current => current.filter(note => note.id !== selected.id));
      try { window.sessionStorage.removeItem(sessionDraftKey(ownerId, selected.id)); } catch { /* Browser storage may be unavailable. */ }
      if (epoch !== selectionEpochRef.current) return;
      selectionEpochRef.current += 1;
      setTagInput('');
      setSelected(null);
      setEditor(EMPTY_NOTE);
      setBaseline(EMPTY_NOTE);
      setVersions([]);
      pauseSaving(false);
      setNotice('Note deleted.');
    } catch (deleteError) {
      if (ownerId === ownerRef.current) setError(deleteError?.message || 'The note could not be deleted. Retry in a moment.');
    } finally { if (savingRef.current === operation) { savingRef.current = false; setSaving(false); } }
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
    if (savingRef.current || focusLoadingRef.current || !selected?.id) return;
    try {
      verifyNoteVersionHistory([version], selected.id, ownerRef.current);
    } catch {
      setVersionError('This saved version could not be verified. Your draft is unchanged.');
      return;
    }
    if (dirty && !window.confirm('Replace the current draft with this saved version?')) return;
    const next = editorValue(version.snapshot);
    setEditor(next);
    setTagInput(next.tags.join(', '));
    pauseSaving(true);
    setNotice(`Version ${version.version} loaded as a draft. Save manually to restore it as the current note.`);
  };

  return (
    <div className="eylo-page premium-notes-page max-w-6xl">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border bg-card p-5 sm:p-8">
        <div>
          <p className="eylo-eyebrow">Personal workspace</p>
          <h1 className="eylo-page-heading">Notes</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Private, linked to projects, with earlier versions.</p>
          <SearchAllLink className="mt-2" />
        </div>
        <button type="button" onClick={createDraft} disabled={focusLoading} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <FilePlus2 size={16} aria-hidden="true" /> New note
        </button>
      </header>

      <form onSubmit={runSearch} className="mb-8 flex max-w-2xl gap-2 rounded-2xl border border-border/70 bg-card/60 p-2">
        <label htmlFor="note-search" className="sr-only">Search notes</label>
        <div className="relative flex-1">
          <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input id="note-search" disabled={focusLoading} value={searchInput} onChange={event => setSearchInput(event.target.value)} maxLength={200} placeholder="Search note titles and content…" className="min-h-10 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm" />
        </div>
        <button type="submit" disabled={focusLoading} className="min-h-10 rounded-lg border border-border px-4 text-sm font-medium hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Search</button>
      </form>

      {activeSearch && <p className="mb-3 text-xs text-muted-foreground">Full-text results for “{activeSearch}” · <button type="button" onClick={clearSearch} disabled={focusLoading} className="underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Clear search</button></p>}
      {error && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"><span>{error}</span><button type="button" onClick={() => { focusedNoteRef.current = ''; void loadWorkspace(); }} disabled={focusLoading} className="font-semibold underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Retry</button></div>}
      {notice && <p role="status" className="mb-4 text-sm text-muted-foreground">{notice}</p>}

      <div className="grid gap-6 xl:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="min-w-0 rounded-2xl border border-border/80 bg-card p-4 shadow-sm" aria-label="Your notes">
          <div className="flex items-center justify-between px-2 pb-3">
            <h2 className="text-sm font-semibold">Your notes</h2>
            <span className="text-xs text-muted-foreground">{visibleNotes.length}</span>
          </div>
          {availableTags.length > 0 && <div className="mb-3 flex flex-wrap gap-1.5 border-b border-border px-2 pb-3">
            <button type="button" onClick={() => setActiveTag('')} aria-pressed={!activeTag} className={`rounded-full border px-2 py-1 text-[11px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${!activeTag ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>All tags</button>
            {availableTags.map(tag => <button type="button" key={tag} onClick={() => setActiveTag(activeTag === tag ? '' : tag)} aria-pressed={activeTag === tag} className={`rounded-full border px-2 py-1 text-[11px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${activeTag === tag ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>{tag}</button>)}
          </div>}
          <PortableNotesExport notes={visibleNotes} owner={user.id} disabled={loading || saving || focusLoading || Boolean(error)} />
          {loading ? <p role="status" className="px-2 py-5 text-sm text-muted-foreground">Loading notes…</p>
            : visibleNotes.length ? <ul className="space-y-1">{visibleNotes.map(note => <li key={note.id}>
              <button type="button" onClick={() => void chooseNote(note)} disabled={focusLoading} aria-current={selected?.id === note.id ? 'page' : undefined} className={`w-full rounded-lg px-3 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${selected?.id === note.id ? 'bg-secondary' : 'hover:bg-secondary/60'}`}>
                <span className="block truncate text-sm font-medium">{note.title || 'Untitled note'}</span>
                <span className="mt-1 block truncate text-xs text-muted-foreground">{note.content || 'No content yet'}</span>
                <span className="mt-1 block text-[10px] text-muted-foreground">{displayDate(note.updated_date)}</span>
              </button>
            </li>)}</ul>
              : <p className="px-2 py-5 text-sm text-muted-foreground">{activeSearch ? 'No notes matched this search.' : activeTag ? 'No notes use this tag.' : 'Your saved notes will appear here.'}</p>}
        </aside>

        <section className="min-w-0 rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6" aria-label="Note editor">
          {savePaused && <section aria-label="Paused note saving" className="mb-4 space-y-3 rounded-lg border border-border p-3 text-sm">
            <p role="status">Auto-save paused. Review your draft and any previous save before saving manually.</p>
            {selected && <><button type="button" disabled={saving} onClick={() => void reviewLatest()} className="min-h-11 rounded-lg border border-border px-3 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Reload latest saved note for comparison</button>
              <details><summary className="cursor-pointer">Compare loaded saved note</summary><p className="mt-2 font-semibold break-words">{baseline.title}</p><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words">{baseline.content}</pre><p className="mt-2 text-xs">Tags: {baseline.tags.join(', ')} · Project: {projectById.get(baseline.project_id)?.title || baseline.project_id || 'None'}</p></details></>}
          </section>}
          <form onSubmit={saveNote}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">{selected ? `Version ${selected.version || 1}` : 'Unsaved note'}{dirty ? ' · Unsaved changes' : ''}</span>
              <div className="flex flex-wrap gap-2">
                {selected && <button type="button" onClick={exportNote} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><Download size={14} aria-hidden="true" /> Export Markdown</button>}
                {selected && <button type="button" onClick={() => void deleteNote()} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-destructive/30 px-3 text-xs text-destructive hover:bg-destructive/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><Trash2 size={14} aria-hidden="true" /> Delete</button>}
                <button type="submit" disabled={focusLoading || saving || (!dirty && Boolean(selected))} className="inline-flex min-h-9 scroll-mt-24 scroll-mb-24 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><Save size={14} aria-hidden="true" />{saving ? 'Saving…' : 'Save note'}</button>
              </div>
            </div>
            <label htmlFor="note-title" className="sr-only">Note title</label>
            <input id="note-title" disabled={focusLoading} required maxLength={200} value={editor.title} onChange={event => setEditor(current => ({ ...current, title: event.target.value }))} placeholder="Untitled note" className="mb-3 min-h-12 w-full border-0 bg-transparent text-2xl font-semibold outline-none placeholder:text-muted-foreground/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" />
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-muted-foreground"><span className="mb-1.5 flex items-center gap-1.5"><Tag size={13} aria-hidden="true" /> Tags, comma separated</span>
                <input disabled={focusLoading} value={tagInput} onChange={event => setTagInput(event.target.value)} maxLength={1300} placeholder="methods, grant, reading" className="min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" />
              </label>
              <label className="block text-xs font-medium text-muted-foreground"><span className="mb-1.5 flex items-center gap-1.5"><Link2 size={13} aria-hidden="true" /> Link to a project</span>
                <select disabled={focusLoading} value={editor.project_id} onChange={event => setEditor(current => ({ ...current, project_id: event.target.value }))} className="min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground">
                  <option value="">No project</option>
                  {projects.map(project => <option key={project.id} value={project.id}>{project.title || 'Untitled project'}</option>)}
                </select>
              </label>
            </div>
            <label htmlFor="note-content" className="sr-only">Note content</label>
            <textarea id="note-content" disabled={focusLoading} maxLength={100000} rows={18} value={editor.content} onChange={event => setEditor(current => ({ ...current, content: event.target.value }))} placeholder="Write your note…" className="min-h-[48vh] w-full resize-y rounded-xl border border-border bg-background p-4 text-sm leading-6 text-foreground outline-none focus:ring-2 focus:ring-primary/30" />
            <div className="mt-2 flex justify-between text-[11px] text-muted-foreground"><span>Private to your account · First save is manual; subsequent edits auto-save unless paused</span><span>{editor.content.length.toLocaleString()} / 100,000</span></div>
          </form>

          {selected && <section className="mt-7 border-t border-border pt-5" aria-labelledby="note-history-heading">
            <h2 id="note-history-heading" className="mb-3 flex items-center gap-2 text-sm font-semibold"><History size={15} aria-hidden="true" /> Version history</h2>
            {versionError && <p role="status" className="mb-3 text-xs text-muted-foreground">{versionError}</p>}
            {!versionError && versions.length === 0 ? <p className="text-xs text-muted-foreground">Older versions appear here after the note changes.</p> : <ul className="space-y-2">{versions.map(version => <li key={version.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/40 px-3 py-2">
              <span className="text-xs text-muted-foreground">Version {version.version} · {displayDate(version.created_date)}</span>
              <button type="button" onClick={() => restoreVersion(version)} disabled={saving || focusLoading} className="text-xs font-medium text-primary underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Load as draft</button>
            </li>)}</ul>}
          </section>}
        </section>
      </div>
    </div>
  );
}


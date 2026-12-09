import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Download, FilePlus2, Loader2, RotateCcw, Save } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/lib/supabaseClient';
import { createEyloFilesService } from '@/services/eylo-files.mjs';
import { formatMarkdownSelection, ensureMarkdownFilename, readEditableDocumentVersion } from '@/lib/document-markdown.mjs';
import { discardDocumentDraft, readDocumentDraft } from '@/lib/document-draft-recovery.mjs';
import { useAuth } from '@/lib/AuthContext';
import { useToast } from '@/components/ui/use-toast';

const files = createEyloFilesService(supabase);
const EMPTY_TITLE = 'Untitled research note.md';
const EMPTY_BODY = '# Research note\n\nStart with a question, evidence, or an idea.\n';
const MAX_DOCUMENT_CHARACTERS = 200_000;


function draftStorageKey(userId, fileId) {
  return `eylo:document-draft:${userId}:${fileId || 'new'}`;
}

function getDraftStorage() {
  try { return window.sessionStorage; } catch { return null; }
}

function saveDownload(content, name) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function DocumentEditor() {
  const { user } = useAuth();
  const { id } = useParams();
  if (!user?.id) return <div className="eylo-page">Sign in to open your private document editor.</div>;
  return <OwnedDocumentEditor key={JSON.stringify([user.id, id || 'new'])} user={user} />;
}

function OwnedDocumentEditor({ user }) {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const location = useLocation();
  const ownerId = user.id;
  const { toast } = useToast();
  const [file, setFile] = useState(null);
  const [name, setName] = useState(EMPTY_TITLE);
  const [body, setBody] = useState(EMPTY_BODY);
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const [selectedVersion, setSelectedVersion] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const operationRef = useRef(null);
  const [error, setError] = useState('');
  const [recoveredDraft, setRecoveredDraft] = useState(false);
  const [loadedKey, setLoadedKey] = useState('');
  const loadGeneration = useRef(0);
  const editorRef = useRef(null);
  // Navigation state is a local draft handoff, never a saved file or authority to read another project.
  // Router state may survive a sign-out or account switch in browser history.
  // Private review outlines must never be handed to another authenticated user.
  const candidateOutline = location.state?.reviewOutline;
  const reviewOutline = isNew && user?.id && candidateOutline
    && typeof candidateOutline === 'object' && candidateOutline.userId === user.id
    ? candidateOutline : null;
  const outlineProjectId = typeof reviewOutline?.projectId === 'string' ? reviewOutline.projectId.slice(0, 100) : '';
  const key = useMemo(() => draftStorageKey(user?.id || 'unknown',
    isNew ? (outlineProjectId ? `review-${outlineProjectId}` : null) : id), [user?.id, isNew, id, outlineProjectId]);
  const documentReady = !loading && loadedKey === key;
  const dirty = isNew || !savedSnapshot || name !== savedSnapshot.name || body !== savedSnapshot.body;

  const loadDocument = useCallback(async () => {
    const generation = ++loadGeneration.current;
    setLoading(true);
    setError('');
    setFile(null);
    setLoadedKey('');
    setRecoveredDraft(false);
    try {
      let nextFile = null;
      let nextName = EMPTY_TITLE;
      let nextBody = EMPTY_BODY;
      if (!isNew) {
        nextFile = await files.get(id, ownerId);
        if (generation !== loadGeneration.current) return;
        if (!nextFile) throw new Error('This document was not found or is not available to your account.');
        if (!['text/markdown', 'text/plain'].includes(nextFile.mime_type)) {
          throw new Error('Only Markdown and plain-text files can be opened in the document editor.');
        }
        const latest = nextFile.versions[0];
        if (!latest) throw new Error('This document has no saved version to open.');
        nextName = nextFile.name;
        nextBody = await readEditableDocumentVersion(latest, version => files.download(version, ownerId), MAX_DOCUMENT_CHARACTERS);
        if (generation !== loadGeneration.current) return;
      }
      if (isNew && reviewOutline) {
        const candidateBody = typeof reviewOutline.body === 'string' ? reviewOutline.body : '';
        const candidateFilename = typeof reviewOutline.filename === 'string' ? reviewOutline.filename : '';
        if (candidateBody.length > MAX_DOCUMENT_CHARACTERS) throw new Error('The review outline exceeds the editor limit.');
        if (candidateBody.trim()) {
          nextBody = candidateBody;
          nextName = candidateFilename.trim().slice(0, 240) || EMPTY_TITLE;
        }
      }
      if (nextBody.length > MAX_DOCUMENT_CHARACTERS) throw new Error('This document is larger than the editor limit. Download it from EYLO Files instead.');
      setFile(nextFile);
      const snapshot = isNew && reviewOutline && nextBody !== EMPTY_BODY
        ? { name: EMPTY_TITLE, body: EMPTY_BODY }
        : { name: nextName, body: nextBody };
      setSavedSnapshot(snapshot);
      setName(nextName);
      setBody(nextBody);
      setLoadedKey(key);
      const recovered = readDocumentDraft(getDraftStorage(), key, MAX_DOCUMENT_CHARACTERS);
      if (recovered) {
        setName(recovered.name);
        setBody(recovered.body);
        setRecoveredDraft(true);
      }
    } catch (cause) {
      if (generation === loadGeneration.current) setError(cause?.message || 'The document could not be opened.');
    } finally {
      if (generation === loadGeneration.current) setLoading(false);
    }
  }, [id, isNew, key, reviewOutline, ownerId]);

  useEffect(() => {
    void loadDocument();
    return () => { loadGeneration.current += 1; };
  }, [loadDocument]);

  useEffect(() => {
    if (loading || loadedKey !== key) return;
    try {
      if (dirty) sessionStorage.setItem(key, JSON.stringify({ name, body }));
      else sessionStorage.removeItem(key);
    } catch {
      // The editor continues to work when browser storage is disabled.
    }
  }, [body, dirty, key, loading, loadedKey, name]);

  async function save() {
    if (operationRef.current || saving || restoring || !documentReady || !dirty) return;
    const generation = loadGeneration.current;
    const operation = {};
    operationRef.current = operation;
    setSaving(true);
    setError('');
    try {
      const filename = ensureMarkdownFilename(name);
      if (body.length > MAX_DOCUMENT_CHARACTERS) throw new Error('The document exceeds the editor’s 200,000 character limit.');
      const payload = new File([body], filename, { type: 'text/markdown' });
      if (isNew) {
        const created = await files.upload(payload, { description: 'Markdown document created in EYLO Document Editor', expectedOwnerId: ownerId });
        if (generation !== loadGeneration.current) return;
        discardDocumentDraft(getDraftStorage(), key);
        toast({ title: 'Document created', description: 'Your document is stored in EYLO Files with version history.' });
        navigate(`/documents/${created.id}`, { replace: true });
      } else {
        const updated = await files.addVersion(id, payload, ownerId);
        if (generation !== loadGeneration.current) return;
        const snapshot = { name: updated.name, body };
        setFile(current => current ? { ...current, ...updated } : current);
        setName(updated.name);
        setSavedSnapshot(snapshot);
        setRecoveredDraft(false);
        discardDocumentDraft(getDraftStorage(), key);
        toast({ title: 'New document version saved', description: 'The previous version remains in EYLO Files.' });
        await loadDocument();
      }
    } catch (cause) {
      if (generation !== loadGeneration.current) return;
      setError(cause?.message || 'Your changes could not be saved. The draft is still available in this tab.');
      toast({ title: 'Save failed', description: cause?.message || 'Your draft remains in this tab.', variant: 'destructive' });
    } finally {
      if (operationRef.current === operation) { operationRef.current = null; setSaving(false); }
    }
  }

  async function loadSelectedVersion() {
    const generation = loadGeneration.current;
    const version = file?.versions.find(item => item.id === selectedVersion);
    if (!documentReady || saving || restoring || operationRef.current || !version) return;
    if (dirty && !window.confirm('Replace your unsaved edits with the selected saved version?')) return;
    const operation = {};
    operationRef.current = operation;
    setRestoring(true);
    setError('');
    try {
      const text = await readEditableDocumentVersion(version, item => files.download(item, ownerId), MAX_DOCUMENT_CHARACTERS);
      if (generation !== loadGeneration.current) return;
      setBody(text);
      setRecoveredDraft(false);
      toast({ title: `Version ${version.version_number} loaded`, description: 'Save to create a new version; history will be preserved.' });
    } catch (cause) {
      if (generation !== loadGeneration.current) return;
      setError(cause?.message || 'This version could not be loaded.');
    } finally {
      if (operationRef.current === operation) { operationRef.current = null; setRestoring(false); }
    }
  }

  function discardRecoveredDraft() {
    if (!documentReady || !recoveredDraft || saving || restoring || operationRef.current || !savedSnapshot) return;
    discardDocumentDraft(getDraftStorage(), key);
    setName(savedSnapshot.name);
    setBody(savedSnapshot.body);
    setRecoveredDraft(false);
    setError('');
  }

  function formatSelection(kind) {
    const editor = editorRef.current;
    if (!documentReady || saving || restoring || operationRef.current || !editor) return;
    const formatted = formatMarkdownSelection(body, editor.selectionStart, editor.selectionEnd, kind, MAX_DOCUMENT_CHARACTERS);
    if (!formatted) return;
    setBody(formatted.body);
    editor.focus();
    // Update the DOM selection after React commits the controlled text value.
    requestAnimationFrame(() => {
      if (editorRef.current === editor && editor.value === formatted.body) {
        editor.setSelectionRange(formatted.start, formatted.end);
      }
    });
  }

  function exportDocument() {
    if (!documentReady || operationRef.current) return;
    try { saveDownload(body, ensureMarkdownFilename(name)); }
    catch (cause) { setError(cause?.message || 'The document could not be exported.'); }
  }

  return (
    <div className="eylo-page">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/files" aria-label="Back to EYLO Files" className="grid h-10 w-10 place-items-center rounded-xl border border-border hover:bg-secondary"><ArrowLeft size={17} aria-hidden="true" /></Link>
          <div><p className="text-xs font-semibold uppercase tracking-[.16em] text-primary">EYLO Create</p><h1 className="text-xl font-semibold">Document Editor</h1></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportDocument} disabled={!documentReady || saving || restoring} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm font-medium hover:bg-secondary disabled:opacity-50"><Download size={15} aria-hidden="true" />Export Markdown</button>
          <button type="button" onClick={() => void save()} disabled={!documentReady || saving || restoring || !dirty} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">{saving ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />}{saving ? 'Saving…' : isNew ? 'Create document' : 'Save version'}</button>
        </div>
      </header>
      <p role="note" className="mb-4 rounded-xl border border-border bg-card px-4 py-3 text-xs leading-5 text-muted-foreground">Documents are saved as Markdown in your private EYLO Files workspace. Each save creates a recoverable version; Markdown export is a valid plain-text `.md` file.</p>
      {error && <p role="alert" className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">{error}</p>}
      {restoring && <p role="status" className="mb-4 text-sm text-muted-foreground">Opening the selected version. Your current editor is temporarily locked.</p>}
      {recoveredDraft && <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm"><span>Unsaved changes were recovered for this account and document. Save to keep them in EYLO Files.</span><button type="button" onClick={discardRecoveredDraft} disabled={saving || restoring} className="min-h-10 rounded-lg border border-border px-3 text-xs font-semibold">Discard recovered draft</button></div>}
      {isNew && reviewOutline && !loading && !recoveredDraft && dirty && <p role="status" className="mb-4 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">Your source-linked review outline is ready to edit. It has not been saved to EYLO Files. Select Save version when you choose to keep it.</p>}
      {loading ? <div role="status" className="grid min-h-48 place-items-center text-sm text-muted-foreground"><Loader2 className="animate-spin" size={18} aria-hidden="true" />Opening document…</div> : !documentReady ? <div className="rounded-xl border border-border bg-card p-5"><p className="text-sm text-muted-foreground">The document is not ready to edit or export.</p><button type="button" onClick={() => void loadDocument()} className="mt-3 min-h-11 rounded-lg border border-border px-4 text-sm font-semibold">Retry opening document</button></div> : <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <section className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6" aria-label="Document editing surface">
          <label className="block text-xs font-semibold text-muted-foreground">Document title
            <input disabled={saving || restoring} value={name} onChange={event => setName(event.target.value)} maxLength={240} className="mt-1 min-h-12 w-full rounded-xl border border-border bg-background px-3 text-base font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </label>
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Markdown formatting">
            {['bold', 'italic', 'code'].map(kind => <button key={kind} type="button" disabled={saving || restoring} onMouseDown={event => event.preventDefault()} onClick={() => formatSelection(kind)} className="min-h-10 rounded-lg border border-border px-3 text-sm capitalize hover:bg-secondary disabled:opacity-50">{kind}</button>)}
          </div>
          <label className="mt-3 block text-xs font-semibold text-muted-foreground">Document text (Markdown)
            <textarea ref={editorRef} disabled={saving || restoring} value={body} onChange={event => setBody(event.target.value)} maxLength={MAX_DOCUMENT_CHARACTERS} spellCheck className="mt-1 min-h-[60vh] w-full resize-y rounded-xl border border-border bg-background p-4 font-mono text-sm leading-6 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" aria-describedby="editor-status" />
          </label>
          <p id="editor-status" className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span>{dirty ? 'Unsaved changes' : 'All changes saved'}</span><span>{body.length.toLocaleString()} / {MAX_DOCUMENT_CHARACTERS.toLocaleString()} characters</span></p>
        </section>
        <aside className="h-fit rounded-2xl border border-border bg-card p-4">
          <h2 className="font-semibold">Version history</h2>
          {!file ? <p className="mt-2 text-sm text-muted-foreground">Your first save creates the document in EYLO Files.</p> : file.versions.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No saved versions are available.</p> : <>
            <label className="mt-3 block text-xs text-muted-foreground">Saved version
              <select disabled={saving || restoring} value={selectedVersion} onChange={event => setSelectedVersion(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-2 text-sm text-foreground" aria-label="Choose a saved document version">
                <option value="">Choose a version</option>
                {file.versions.map(version => <option key={version.id} value={version.id}>Version {version.version_number} · {new Date(version.created_at).toLocaleString()}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => void loadSelectedVersion()} disabled={!documentReady || saving || restoring || !selectedVersion} className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-secondary disabled:opacity-50"><RotateCcw size={14} aria-hidden="true" />{restoring ? 'Opening version…' : 'Load selected version'}</button>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">Loading an older version changes the editor draft only. Save it to create a new version; existing history is not overwritten.</p>
          </>}
          <Link to="/files" className="mt-4 inline-flex min-h-10 items-center gap-2 text-xs font-semibold text-primary hover:underline"><FilePlus2 size={14} aria-hidden="true" />Open EYLO Files</Link>
        </aside>
      </div>}
    </div>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BookOpen, Download, FileText, Loader2, Plus, Save, Search } from 'lucide-react';
import { searchAllPapersWithStatus } from '@/lib/eyra-api';
import { buildCanvasOutline, CLAIM_STATUS, createEvidenceClaim, normalizeCanvasSnapshot } from '@/lib/research-canvas.mjs';
import { toBibTeX } from '@/utils/citation-export';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { saveScholarlyPaper } from '@/lib/research-gap-literature-save.mjs';

function downloadText(content, filename, type = 'text/markdown;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ResearchCanvas() {
  const { user } = useAuth();
  const ownerId = user?.id || '';
  const [question, setQuestion] = useState('');
  const [query, setQuery] = useState('');
  const [papers, setPapers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [claims, setClaims] = useState([]);
  const [claimText, setClaimText] = useState('');
  /** @type {string} */
  const initialClaimStatus = CLAIM_STATUS.INSUFFICIENT;
  const [claimStatus, setClaimStatus] = useState(initialClaimStatus);
  const [pdfPages, setPdfPages] = useState([]);
  const [pdfName, setPdfName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pageLinks, setPageLinks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState('');
  const [savingProject, setSavingProject] = useState(false);
  const [projectNotice, setProjectNotice] = useState('');
  const activeController = useRef(null);
  const loadGeneration = useRef(0);

  useEffect(() => {
    if (!ownerId) return undefined;
    const generation = ++loadGeneration.current;
    setProjects([]);
    setProjectId('');
    setProjectNotice('');
    base44.entities.Project.list('-updated_date', 100, ownerId).then(items => {
      if (loadGeneration.current !== generation) return;
      setProjects(Array.isArray(items) ? items : []);
    }).catch(() => {
      if (loadGeneration.current === generation) setProjectNotice('Projects could not be loaded. Library and export remain available.');
    });
    return () => { loadGeneration.current += 1; activeController.current?.abort(); };
  }, [ownerId]);

  useEffect(() => {
    if (!ownerId || !projectId) return;
    const generation = ++loadGeneration.current;
    setProjectNotice('');
    Promise.all([
      base44.entities.Project.get(projectId, ownerId),
      base44.entities.SavedPaper.filter({ project_id: projectId }, '-created_date', 100, ownerId),
    ]).then(([project, saved]) => {
      if (loadGeneration.current !== generation) return;
      if (project?.id !== projectId) throw new Error('The selected project could not be verified.');
      const snapshot = normalizeCanvasSnapshot(project.research_canvas);
      if (snapshot) {
        setQuestion(snapshot.question);
        setClaims(snapshot.claims);
        setSelectedIds(snapshot.selectedPaperIds);
      }
      const libraryPapers = (Array.isArray(saved) ? saved : []).map((paper, index) => ({
        ...paper,
        id: String(paper.source_id || paper.id || `saved-paper-${index}`),
      }));
      setPapers(libraryPapers);
    }).catch(() => {
      if (loadGeneration.current === generation) setProjectNotice('The project or its saved papers could not be loaded.');
    });
  }, [ownerId, projectId]);

  const selectedPapers = useMemo(
    () => papers.filter(paper => selectedIds.includes(String(paper.id))),
    [papers, selectedIds],
  );
  const draft = useMemo(() => {
    if (!question.trim()) return '';
    try { return buildCanvasOutline({ question, papers: selectedPapers, claims }); }
    catch { return ''; }
  }, [question, selectedPapers, claims]);

  const search = async event => {
    event?.preventDefault();
    const text = (query || question).trim();
    if (!text) return;
    activeController.current?.abort();
    const controller = new AbortController();
    activeController.current = controller;
    setLoading(true);
    setError('');
    setPapers([]);
    try {
      const result = await searchAllPapersWithStatus(text, {
        level: 'researcher',
        goal: 'review',
        recency: 'balanced',
        limit: 24,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setPapers((result.papers || []).map((paper, index) => ({
        ...paper,
        id: String(paper._dedupeKey || paper.id || paper.doi || paper.url || `paper-${index}`),
      })));
      if (!result.papers?.length) setError('No strong live records matched. No answer has been inferred.');
    } catch {
      if (!controller.signal.aborted) setError('The scholarly indexes could not be queried. Retry with a more specific question.');
    } finally {
      if (activeController.current === controller) setLoading(false);
    }
  };

  const togglePaper = id => {
    setSelectedIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  };

  const addClaim = event => {
    event?.preventDefault();
    try {
      setClaims(current => [...current, createEvidenceClaim({
        text: claimText,
        status: claimStatus,
        sourceIds: selectedIds,
        pageLinks,
      })]);
      setClaimText('');
      setPageLinks([]);
    } catch (cause) {
      setError(cause?.message || 'The claim could not be added.');
    }
  };

  const extractPdf = async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    setPdfPages([]);
    setPdfName(file.name);
    try {
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const data = new Uint8Array(await file.arrayBuffer());
      const pdf = await pdfjs.getDocument({ data, useSystemFonts: false, stopAtErrors: true }).promise;
      const pages = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const text = content.items
          .filter(item => Object.prototype.hasOwnProperty.call(item, 'str'))
          .map(item => /** @type {{ str: string }} */ (item).str)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        pages.push({ page: pageNumber, text });
      }
      setPdfPages(pages);
    } catch {
      setPdfPages([]);
      setError('This PDF could not be read locally. The file was not uploaded and no text was inferred.');
    }
  };

  const exportMarkdown = () => {
    if (!draft) return;
    downloadText(draft, 'eylo-research-draft.md');
  };

  const exportBibTeX = () => downloadText(
    toBibTeX(selectedPapers),
    'eylo-bibliography.bib',
    'application/x-bibtex;charset=utf-8',
  );

  const saveToProject = async () => {
    if (!ownerId || !projectId || savingProject) return;
    const project = projects.find(item => item.id === projectId);
    if (!project?.id) {
      setProjectNotice('Choose an authorized project first.');
      return;
    }
    setSavingProject(true);
    setProjectNotice('');
    try {
      for (const paper of selectedPapers) {
        await saveScholarlyPaper({
          entities: base44.entities,
          paper: { ...paper, id: paper.source_id || paper.id },
          project,
          expectedOwnerId: ownerId,
        });
      }
      const saved = await base44.entities.Project.updateIfUnchanged(
        projectId,
        {
          research_canvas: {
            question,
            selectedPaperIds: selectedIds,
            claims,
            saved_at: new Date().toISOString(),
          },
        },
        project.updated_date,
        ownerId,
      );
      if (saved?.id !== projectId) throw new Error('The project save could not be verified.');
      setProjects(current => current.map(item => item.id === projectId ? saved : item));
      setProjectNotice('Saved privately to this project. You can reopen it from here.');
    } catch (cause) {
      setProjectNotice(cause?.code === 'PAPER_PROJECT_CONFLICT'
        ? 'A selected source belongs to another project. Its existing project link was preserved.'
        : cause?.message || 'The canvas could not be saved. Your current view remains available.');
    } finally {
      setSavingProject(false);
    }
  };

  return (
    <main className="mx-auto min-h-[calc(100vh-4rem)] max-w-[1600px] px-3 py-4 sm:px-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">Evidence workspace</p>
          <h1 className="mt-1 font-heading text-2xl font-bold text-foreground">Research Canvas</h1>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={exportMarkdown} disabled={!draft} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-semibold disabled:opacity-50"><Download size={15}/>Markdown</button>
          <button type="button" onClick={exportBibTeX} disabled={!selectedPapers.length} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-semibold disabled:opacity-50"><Download size={15}/>BibTeX</button>
          <Link to="/library" className="inline-flex min-h-11 items-center rounded-xl border border-border bg-card px-3 text-sm font-semibold">Library</Link>
        </div>
      </div>

      <section className="mb-4 rounded-2xl border border-border bg-card p-3 sm:p-4">
        <label htmlFor="research-question" className="mb-2 block text-xs font-semibold text-foreground">Research question</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <textarea id="research-question" value={question} onChange={event => setQuestion(event.target.value)} maxLength={500} rows={2} placeholder="What evidence, comparison or research gap do you need to investigate?" className="min-h-14 flex-1 resize-y rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none focus:border-primary/50"/>
          <button type="button" onClick={search} disabled={loading || !question.trim()} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{loading ? <Loader2 size={16} className="animate-spin"/> : <Search size={16}/>} Find papers</button>
        </div>
        {error && <p role="alert" className="mt-3 flex items-start gap-2 text-sm text-destructive"><AlertTriangle size={16} className="mt-0.5"/> {error}</p>}
      </section>

      <section className="mb-4 flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-3">
        <label className="min-w-[220px] flex-1 text-xs font-semibold">Project
          <select value={projectId} onChange={event => setProjectId(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm">
            <option value="">No project selected</option>
            {projects.map(project => <option key={project.id} value={project.id}>{project.title || 'Untitled project'}</option>)}
          </select>
        </label>
        <button type="button" onClick={saveToProject} disabled={!ownerId || !projectId || savingProject} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {savingProject ? <Loader2 size={15} className="animate-spin"/> : <Save size={15}/>} Save to project
        </button>
        {projectNotice && <p role="status" className="basis-full text-xs text-muted-foreground">{projectNotice}</p>}
      </section>

      <div className="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)_340px]">
        <aside className="rounded-2xl border border-border bg-card p-3" aria-label="Papers">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold">Papers</h2>
            <span className="text-xs text-muted-foreground">{selectedIds.length} selected</span>
          </div>
          <input value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') void search(event); }} placeholder="Refine search" className="mb-3 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"/>
          <div className="max-h-[620px] space-y-2 overflow-y-auto pr-1">
            {papers.map(paper => (
              <article key={paper.id} className={`rounded-xl border p-3 ${selectedIds.includes(paper.id) ? 'border-primary bg-primary/5' : 'border-border bg-background'}`}>
                <button type="button" onClick={() => togglePaper(paper.id)} aria-pressed={selectedIds.includes(paper.id)} className="w-full text-left">
                  <span className="block text-sm font-semibold leading-5">{paper.title}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{paper.authors || 'Authors unavailable'} · {paper.year || 'Year unavailable'}</span>
                </button>
                {paper.url && <a href={paper.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-9 items-center gap-1 text-xs text-primary">Open source <BookOpen size={12}/></a>}
              </article>
            ))}
            {!loading && !papers.length && <p className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">Search results will appear here.</p>}
          </div>
        </aside>

        <section className="min-w-0 rounded-2xl border border-border bg-card p-4" aria-label="Draft">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold"><FileText size={16}/>Evidence draft</h2>
            {draft && <span className="text-xs text-muted-foreground">Local preview · not published</span>}
          </div>
          {draft ? <textarea value={draft} readOnly aria-label="Evidence draft preview" className="min-h-[520px] w-full resize-y rounded-xl border border-border bg-background p-4 font-mono text-xs leading-6 text-foreground"/> : <div className="grid min-h-[520px] place-items-center rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Enter a question and add source-supported claims to build the draft.</div>}
        </section>

        <aside className="space-y-4" aria-label="EYRA evidence panel">
          <section className="rounded-2xl border border-border bg-card p-3">
            <h2 className="text-sm font-bold">Add claim</h2>
            <form onSubmit={addClaim} className="mt-3 space-y-3">
              <textarea value={claimText} onChange={event => setClaimText(event.target.value)} maxLength={1200} rows={5} placeholder="Write only what the selected sources or PDF excerpts support…" className="w-full resize-y rounded-xl border border-border bg-background px-3 py-2 text-sm"/>
              <label className="block text-xs font-semibold">Evidence status
                <select value={claimStatus} onChange={event => setClaimStatus(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm">
                  <option value={CLAIM_STATUS.SUPPORTED}>Supported</option>
                  <option value={CLAIM_STATUS.PARTIAL}>Partially supported</option>
                  <option value={CLAIM_STATUS.CONFLICTING}>Conflicting</option>
                  <option value={CLAIM_STATUS.INSUFFICIENT}>Insufficient evidence</option>
                </select>
              </label>
              <button type="submit" disabled={!claimText.trim()} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/5 text-sm font-semibold text-primary disabled:opacity-50"><Plus size={15}/> Add to draft</button>
            </form>
          </section>

          <section className="rounded-2xl border border-border bg-card p-3">
            <h2 className="text-sm font-bold">PDF evidence</h2>
            <input type="file" aria-label="Add a PDF as evidence" accept="application/pdf" onChange={extractPdf} className="mt-3 block w-full text-xs"/>
            {pdfName && <p className="mt-2 text-xs text-muted-foreground">{pdfName} · {pdfPages.length} pages</p>}
            <div className="mt-3 max-h-[260px] space-y-2 overflow-y-auto">
              {pdfPages.map(item => (
                <button key={item.page} type="button" onClick={() => setPageLinks(current => [...current, { sourceId: selectedIds[0], page: item.page, excerpt: item.text.slice(0, 500) }])} className="block w-full rounded-xl border border-border bg-background p-3 text-left">
                  <span className="text-xs font-bold">Page {item.page}</span>
                  <span className="mt-1 line-clamp-3 block text-xs leading-5 text-muted-foreground">{item.text || 'No extractable text.'}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-3">
            <h2 className="text-sm font-bold">Claims</h2>
            <div className="mt-3 space-y-2">
              {claims.map((claim, index) => (
                <div key={index} className="rounded-xl border border-border p-3">
                  <span className="text-[10px] font-bold uppercase text-primary">{claim.status}</span>
                  <p className="mt-1 text-xs leading-5">{claim.text}</p>
                  <p className="mt-2 text-[10px] text-muted-foreground">{claim.sourceIds.length ? `${claim.sourceIds.length} source(s)` : 'No source'} · {claim.pageLinks.length} page link(s)</p>
                </div>
              ))}
              {!claims.length && <p className="text-xs text-muted-foreground">No claims added.</p>}
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}

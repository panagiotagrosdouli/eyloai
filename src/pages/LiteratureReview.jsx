import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, Download, RefreshCw, Save } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { findLiteratureDuplicateCandidates } from '@/lib/literature-duplicates.mjs';
import { auditReviewMethods } from '@/lib/literature-review-methods-audit.mjs';
import { createReviewEvidenceOutline } from '@/lib/literature-review-draft.mjs';
import ReviewDataExtraction from '@/components/projects/ReviewDataExtraction';
import ReviewScreeningFlow from '@/components/projects/ReviewScreeningFlow';
import ReviewSynthesisReadiness from '@/components/projects/ReviewSynthesisReadiness';
import ReviewResultMatrix from '@/components/projects/ReviewResultMatrix';
import { buildReviewResultMatrix, reviewResultMatrixCsv } from '@/lib/literature-review-result-matrix.mjs';
import { loadReviewScreeningPapers, mergeReviewPaperPage, REVIEW_LIBRARY_PAGE_SIZE } from '@/lib/literature-review-sources.mjs';
import {
  emptyReviewProtocol,
  validateReviewProtocol,
  reviewProtocolSnapshot,
  screeningLogCsv,
  screeningCounts, fullTextScreeningCounts, BIAS_APPRAISAL_FIELDS,
  REVIEW_TYPES,
  REVIEW_SCREENING_LIMIT,
  isSafeLiteratureSourceUrl,
  hasUnsavedReviewChanges, REVIEW_FIELD_LIMITS, verifyReviewProtocolSave,
} from '@/lib/literature-review-protocol.mjs';

const FIELD_LABELS = [
  ['question', 'Research question', 'text', 'Define the population, intervention or topic, comparator and outcome where applicable.'],
  ['search_databases', 'Sources searched', 'text', 'Specify sources actually queried; not just sources you intend to query.'],
  ['search_strings', 'Exact search strings', 'textarea', 'Record queries exactly as entered, with Boolean operators and filters.'],
  ['inclusion_criteria', 'Inclusion criteria', 'textarea', 'Specify eligibility by population, design, dates and outcomes.'],
  ['exclusion_criteria', 'Exclusion criteria', 'textarea', 'Specify clear, reproducible reasons for exclusion.'],
  ['methods_notes', 'Methods, deviations and limitations', 'textarea', 'Record any protocol deviations or incomplete database coverage.'],
];

export default function LiteratureReview() {
  const { user } = useAuth();
  if (!user?.id) return <main className="eylo-page premium-literature-review max-w-6xl">Sign in to open your private review protocols.</main>;
  return <OwnedLiteratureReview key={user.id} user={user} />;
}

function OwnedLiteratureReview({ user }) {
  const navigate = useNavigate();
  const saveOperation = useRef(null);
  const [savePaused, setSavePaused] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const preferredProjectId = searchParams.get('project_id') || '';
  const selectionEpochRef = useRef(0);
  const loadEpochRef = useRef(0);
  const activeProjectRef = useRef('');
  const [projects, setProjects] = useState([]);
  const [hasMoreProjects, setHasMoreProjects] = useState(false);
  const [projectOffset, setProjectOffset] = useState(0);
  const [loadingMoreProjects, setLoadingMoreProjects] = useState(false);
  const [loadedForUserId, setLoadedForUserId] = useState('');
  const [papers, setPapers] = useState([]);
  const [hasMorePapers, setHasMorePapers] = useState(false);
  const [paperOffset, setPaperOffset] = useState(0);
  const [loadingMorePapers, setLoadingMorePapers] = useState(false);
  const [pageError, setPageError] = useState('');
  const [unavailablePaperIds, setUnavailablePaperIds] = useState([]);
  const [projectId, setProjectId] = useState('');
  const [protocol, setProtocol] = useState(emptyReviewProtocol);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [screeningQuery, setScreeningQuery] = useState('');
  const [screeningFilter, setScreeningFilter] = useState('all');

  useEffect(() => {
    const epoch = ++loadEpochRef.current;
    selectionEpochRef.current += 1;
    let active = true;
    setLoading(true);
    saveOperation.current = null;
    setSaving(false);
    setSavePaused(false);
    setLoadedForUserId('');
    setProjects([]);
    setPapers([]);
    setHasMoreProjects(false); setProjectOffset(0); setLoadingMoreProjects(false);
    setHasMorePapers(false); setPaperOffset(0); setLoadingMorePapers(false); setPageError('');
    setUnavailablePaperIds([]);
    setError('');
    Promise.all([
      base44.entities.Project.listPage('-updated_date', REVIEW_LIBRARY_PAGE_SIZE, 0, user?.id),
      base44.entities.SavedPaper.listPage('-created_date', REVIEW_LIBRARY_PAGE_SIZE, 0, user?.id),
    ]).then(async ([projectPage, paperPage]) => {
      if (!active || loadEpochRef.current !== epoch) return;
      const projectRows = projectPage.items;
      const paperRows = paperPage.items;
      let authorizedProjects = projectRows;
      if (preferredProjectId && !projectRows.some(project => project.id === preferredProjectId)) {
        // The recent list is a navigation cap, never authority to substitute a
        // different target for an explicit project URL.
        const exact = await base44.entities.Project.get(preferredProjectId, user?.id);
        if (!exact || exact.id !== preferredProjectId) throw new Error('Requested project unavailable.');
        authorizedProjects = [exact, ...projectRows];
      }
      if (!active || loadEpochRef.current !== epoch) return;
      const nextProjectId = preferredProjectId
        || authorizedProjects.find(project => project.id === activeProjectRef.current)?.id
        || authorizedProjects[0]?.id || '';
      const sourceSet = await loadReviewScreeningPapers({
        recentPapers: paperRows,
        protocol: authorizedProjects.find(project => project.id === nextProjectId)?.review_protocol,
        ownerId: user?.id,
        getPaper: (id, ownerId) => base44.entities.SavedPaper.get(id, ownerId),
      });
      if (!active || loadEpochRef.current !== epoch) return;
      setProjects(authorizedProjects);
      setHasMoreProjects(projectPage.hasMore);
      setProjectOffset(projectRows.length);
      setPapers(sourceSet.papers);
      setHasMorePapers(paperPage.hasMore);
      setPaperOffset(paperRows.length);
      setUnavailablePaperIds(sourceSet.unavailableIds);
      setLoadedForUserId(user?.id || '');
      setProjectId(nextProjectId);
    }).catch(() => {
      if (active) {
        setProjects([]); setPapers([]); setProjectId(''); setLoadedForUserId('');
        setError('Could not load the requested private project and saved papers. Check access and your connection, then retry.');
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; loadEpochRef.current += 1; selectionEpochRef.current += 1; saveOperation.current = null; };
  }, [attempt, preferredProjectId, user?.id]);

  const loadMorePapers = async () => {
    if (!user?.id || !hasMorePapers || loadingMorePapers) return;
    const epoch = loadEpochRef.current;
    const offset = paperOffset;
    setLoadingMorePapers(true); setPageError('');
    try {
      const page = await base44.entities.SavedPaper.listPage('-created_date', REVIEW_LIBRARY_PAGE_SIZE, offset, user.id);
      if (epoch !== loadEpochRef.current || user?.id !== loadedForUserId) return;
      setPapers(current => mergeReviewPaperPage(current, page.items));
      setPaperOffset(offset + page.items.length);
      setHasMorePapers(page.hasMore);
    } catch (failure) {
      if (epoch === loadEpochRef.current) setPageError(failure?.message || 'Older saved publications could not be loaded.');
    } finally {
      if (epoch === loadEpochRef.current) setLoadingMorePapers(false);
    }
  };

  const loadMoreProjects = async () => {
    if (!user?.id || !hasMoreProjects || loadingMoreProjects) return;
    const epoch = loadEpochRef.current;
    const offset = projectOffset;
    setLoadingMoreProjects(true); setPageError('');
    try {
      const page = await base44.entities.Project.listPage('-updated_date', REVIEW_LIBRARY_PAGE_SIZE, offset, user.id);
      if (epoch !== loadEpochRef.current || user?.id !== loadedForUserId) return;
      setProjects(current => {
        const known = new Set(current.map(project => String(project.id)));
        return [...current, ...page.items.filter(project => !known.has(String(project.id)))];
      });
      setProjectOffset(offset + page.items.length);
      setHasMoreProjects(page.hasMore);
    } catch (failure) {
      if (epoch === loadEpochRef.current) setPageError(failure?.message || 'Older research projects could not be loaded.');
    } finally {
      if (epoch === loadEpochRef.current) setLoadingMoreProjects(false);
    }
  };

  activeProjectRef.current = projectId;
  const selectedProject = projects.find(project => project.id === projectId);
  useEffect(() => { selectionEpochRef.current += 1; setSaving(false); setMessage(''); }, [projectId]);
  const savedProtocol = selectedProject?.review_protocol || emptyReviewProtocol();
  const hasUnsavedChanges = Boolean(selectedProject && hasUnsavedReviewChanges(protocol, savedProtocol));

  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;
    const warnOnUnload = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnOnUnload);
    return () => window.removeEventListener('beforeunload', warnOnUnload);
  }, [hasUnsavedChanges]);

  const confirmDiscard = () => !hasUnsavedChanges
    || window.confirm('Your review protocol has unsaved changes. Discard these changes?');
  useEffect(() => {
    const saved = selectedProject?.review_protocol;
    const base = emptyReviewProtocol();
    setProtocol(saved && typeof saved === 'object' && !Array.isArray(saved)
      ? { ...base, ...saved, screening: saved.screening === undefined ? [] : saved.screening }
      : base);
  }, [selectedProject?.id, selectedProject?.review_protocol]);

  const updateField = (field, value) => {
    if (saveOperation.current) return;
    setProtocol(current => ({ ...current, [field]: value }));
    setMessage('');
  };

  const updateScreening = (paperId, patch) => {
    if (saveOperation.current) return;
    setProtocol(current => {
      const screening = Array.isArray(current.screening) ? current.screening : [];
      const previous = screening.find(item => item.paper_id === paperId);
      const record = { paper_id: paperId, decision: 'undecided', reason: '', ...previous, ...patch };
      return {
        ...current,
        screening: previous
          ? screening.map(item => item.paper_id === paperId ? record : item)
          : [...screening, record],
      };
    });
    setMessage('');
  };

  const removeScreening = (paperId) => {
    if (saveOperation.current || !window.confirm('Remove this researcher-authored screening decision?')) return;
    setProtocol(current => ({
      ...current,
      screening: current.screening.filter(item => item.paper_id !== paperId),
    }));
    setMessage('');
  };

  const prepare = () => {
    if (!user?.id || loadedForUserId !== user.id || !selectedProject) {
      setError('Choose one of your authorized projects first.');
      return null;
    }
    const result = validateReviewProtocol(protocol, papers.map(paper => String(paper.id)));
    if (!result.ok) {
      setError(result.errors.join(' '));
      return null;
    }
    setError('');
    return result.protocol;
  };

  const save = async () => {
    if (saveOperation.current || savePaused) return;
    const checked = prepare();
    if (!checked) return;
    const operation = {};
    saveOperation.current = operation;
    setSaving(true);
    setMessage('');
    const target = selectedProject;
    const epoch = selectionEpochRef.current;
    try {
      const next = { ...checked, updated_at: new Date().toISOString() };
      const saved = await base44.entities.Project.updateIfUnchanged(target.id, { review_protocol: next }, target.updated_date, user.id);
      if (activeProjectRef.current !== target.id || selectionEpochRef.current !== epoch || saveOperation.current !== operation) return;
      verifyReviewProtocolSave(saved, target.id, next, papers.map(paper => String(paper.id)));
      setProjects(current => current.map(project => project.id === target.id ? saved : project));
      setMessage('Protocol saved privately in this research project.');
    } catch (failure) {
      if (activeProjectRef.current === target.id && selectionEpochRef.current === epoch && saveOperation.current === operation) {
        setSavePaused(true);
        setError('Protocol save could not be confirmed. Export your draft and reload saved records before retrying.');
      }
    } finally {
      if (saveOperation.current === operation) { saveOperation.current = null; setSaving(false); }
    }
  };

  const exportJson = () => {
    const checked = prepare();
    if (!checked) return;
    const snapshot = reviewProtocolSnapshot(selectedProject, checked, papers, new Date().toISOString());
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'eylo-review-protocol.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setMessage('A snapshot of the current editor was exported. Save separately to persist it in EYLO.');
  };

  const exportScreeningCsv = () => {
    const checked = prepare();
    if (!checked) return;
    const snapshot = reviewProtocolSnapshot(selectedProject, checked, papers, new Date().toISOString());
    const blob = new Blob(['\uFEFF', screeningLogCsv(snapshot)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const link = document.createElement('a');
      link.href = url;
      link.download = 'eylo-screening-decisions.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } finally {
      URL.revokeObjectURL(url);
    }
    setMessage('Human-reviewed screening log exported. Save separately to persist your decisions in EYLO.');
  };

  const exportResultMatrix = () => {
    const checked = prepare();
    if (!checked) return;
    try {
      const matrix = buildReviewResultMatrix(checked, papers);
      const csv = reviewResultMatrixCsv(matrix);
      const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
      try {
        const link = document.createElement('a');
        link.href = url; link.download = 'eylo-extracted-results.csv';
        document.body.appendChild(link); link.click(); link.remove();
      } finally { URL.revokeObjectURL(url); }
      setMessage('Researcher-transcribed result matrix exported. Save separately to persist your decisions in EYLO.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Result matrix export failed.'); }
  };

  const startEvidenceOutline = () => {
    if (!user?.id || loadedForUserId !== user.id || !selectedProject || hasUnsavedChanges || savePaused || saveOperation.current) {
      setError('Save your review protocol before preparing an editable evidence outline.');
      return;
    }
    const checked = prepare();
    if (!checked) return;
    try {
      const outline = createReviewEvidenceOutline({ project: selectedProject, protocol: checked, papers });
      navigate('/documents/new', {
        state: { reviewOutline: { userId: user.id, projectId: selectedProject.id, filename: outline.filename, body: outline.body } },
      });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not prepare the evidence outline.');
    }
  };

  const methodsAudit = auditReviewMethods(protocol, { libraryRowsShown: papers.length, listLimit: REVIEW_LIBRARY_PAGE_SIZE, hasMoreLibraryPapers: hasMorePapers });
  // Preserve malformed saved logs. Do not treat them as empty or expose numeric totals.
  const screening = methodsAudit.screeningTotalsAvailable && Array.isArray(protocol.screening) ? protocol.screening : [];
  const unavailableScreening = screening.filter(record => unavailablePaperIds.includes(record.paper_id));
  const counts = screeningCounts({ screening });
  const fullTextCounts = fullTextScreeningCounts({ screening });
  const duplicateCandidates = findLiteratureDuplicateCandidates(papers);
  // Filtering affects presentation only. Unsaved reviewer decisions and exports
  // always use the full screening log rather than the visible subset.
  const visiblePapers = papers.filter(paper => {
    const query = screeningQuery.trim().toLocaleLowerCase();
    const matchesText = !query || [paper.title, paper.authors, paper.doi, paper.year]
      .some(value => String(value || '').toLocaleLowerCase().includes(query));
    const record = screening.find(item => item.paper_id === String(paper.id));
    const matchesDecision = screeningFilter === 'all'
      || (screeningFilter === 'unscreened' ? !record : record?.decision === screeningFilter);
    return matchesText && matchesDecision;
  });

  return (
    <main className="eylo-page premium-literature-review mx-auto max-w-6xl">
      <header className="mb-8 rounded-2xl border border-border bg-card p-5 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">Research methods · Human-reviewed</p>
        <h1 className="mt-2 eylo-page-heading">Literature Review Protocol</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
          Document a reproducible search and screen publications from your private Library.
          Decisions and criteria are researcher-authored; EYLO does not infer study outcomes,
          verify full texts, or claim PRISMA compliance from this form.
        </p>
      </header>

      {loading && <p role="status" className="py-8 text-sm text-muted-foreground">Loading your private research workspaces…</p>}
      {error && <p role="alert" className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">{error} {loading ? null : <button type="button" onClick={() => { if (!saveOperation.current && confirmDiscard()) setAttempt(value => value + 1); }} className="ml-2 underline">Retry load</button>}</p>}
      {pageError && <p role="alert" className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">{pageError} Retry the relevant “Load older” control.</p>}
      {hasUnsavedChanges && !loading && <p role="status" className="mb-3 text-xs font-medium text-amber-600 dark:text-amber-400">Unsaved protocol changes — save before leaving this page.</p>}
      {message && <p role="status" className="mb-4 rounded-xl border border-border bg-secondary/40 p-3 text-sm">{message}</p>}

      {!loading && !error && !projects.length ? (
        <section className="rounded-xl border border-dashed border-border p-6">
          <p className="text-sm text-muted-foreground">Create a private research project to attach your review protocol.</p>
          <Link to="/projects" className="mt-3 inline-block text-sm font-semibold text-primary underline">Open projects</Link>
        </section>
      ) : !loading && projects.length > 0 && (
        <fieldset disabled={saving} aria-label="Literature review editor" aria-busy={saving} className="min-w-0 border-0 p-0">
          <label className="mb-5 block text-sm font-medium">
            Research project
            <select disabled={saving} aria-label="Select literature review project" value={projectId}
              onChange={event => {
                if (saveOperation.current || !confirmDiscard()) return;
                const nextProjectId = event.target.value;
                setProjectId(nextProjectId); setError(''); setMessage('');
                setSearchParams(current => { const next = new URLSearchParams(current); next.set('project_id', nextProjectId); return next; }, { replace: true });
              }}
              className="mt-2 block min-h-11 w-full max-w-xl rounded-xl border border-border bg-background/70 px-3">
              {projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}
            </select>
          </label>
          {hasMoreProjects && <div className="-mt-3 mb-5">
            <button type="button" onClick={loadMoreProjects} disabled={loadingMoreProjects || loading}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium disabled:opacity-50">
              {loadingMoreProjects ? 'Loading older projects…' : 'Load older projects'}
            </button>
          </div>}

          <section aria-label="Review protocol setup" className="mb-8 grid gap-4 rounded-2xl border border-border/70 bg-card/60 p-5 shadow-sm sm:grid-cols-2">
            <label className="text-sm font-medium">Review type
              <select value={protocol.review_type} onChange={event => updateField('review_type', event.target.value)}
                className="mt-2 block min-h-11 w-full rounded-lg border border-border bg-background px-3">
                {REVIEW_TYPES.map(type => <option key={type} value={type}>{type}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">Search date (actual execution date)
              <input type="date" value={protocol.search_date || ''} onChange={event => updateField('search_date', event.target.value)}
                className="mt-2 block min-h-11 w-full rounded-lg border border-border bg-background px-3" />
            </label>
            {FIELD_LABELS.map(([field, label, type, help]) => (
              <label key={field} className={'block text-sm font-medium ' + (type === 'textarea' ? 'sm:col-span-2' : '')}>
                {label}
                {type === 'textarea' ? (
                  <textarea maxLength={REVIEW_FIELD_LIMITS[field]} value={protocol[field] || ''} onChange={event => updateField(field, event.target.value)}
                    rows={field === 'search_strings' ? 4 : 3}
                    className="mt-2 block w-full rounded-lg border border-border bg-background p-3 text-sm" />
                ) : (
                  <input type="text" maxLength={REVIEW_FIELD_LIMITS[field]} value={protocol[field] || ''} onChange={event => updateField(field, event.target.value)}
                    className="mt-2 block min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm" />
                )}
                <span className="mt-1 block text-xs font-normal text-muted-foreground">{help}</span>
              </label>
            ))}
          </section>

          <ReviewScreeningFlow protocol={protocol} authorizedPaperIds={papers.map(paper => String(paper.id))} />
          <ReviewResultMatrix key={'matrix-' + selectedProject?.id} protocol={protocol} papers={papers} onExport={exportResultMatrix} />
          {!hasUnsavedChanges && !savePaused && loadedForUserId === user.id && selectedProject?.review_protocol && <ReviewSynthesisReadiness key={'synthesis-' + selectedProject.id} protocol={savedProtocol} papers={papers} userId={user.id} />}

          <section className="mb-8 rounded-2xl border border-border/80 bg-card p-5 shadow-sm" aria-labelledby="review-methods-audit">
            <h2 id="review-methods-audit" className="text-base font-semibold">Methods documentation checklist</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {methodsAudit.recorded} of {methodsAudit.requiredDocumentation} documentation fields recorded.
              This inventory is not a review-quality score, complete search certification, or PRISMA compliance claim.
            </p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {methodsAudit.entries.map(item => (
                <li key={item.id} className="flex gap-2 text-xs text-foreground">
                  <span aria-hidden="true">{item.recorded ? '✓' : '○'}</span>
                  {item.label}: {item.recorded ? 'Recorded' : 'Missing'}
                </li>
              ))}
            </ul>
            <div className="mt-4 rounded-xl border border-border/70 bg-background/40 p-4">
              <h3 className="text-sm font-semibold">Recorded title/abstract exclusion reasons</h3>
              <p className="mt-1 text-xs text-muted-foreground">Counts group exact researcher-entered reasons after trimming whitespace. They are not full-text exclusion counts or a PRISMA flow.</p>
              {!methodsAudit.exclusionReasonsAvailable ? <p className="mt-2 text-xs">Correct the screening log to view totals.</p> : <>
                {methodsAudit.exclusionReasons.length > 0 ? <dl className="mt-2 space-y-1 text-sm">{methodsAudit.exclusionReasons.map(item => <div key={item.reason} className="flex items-start justify-between gap-3"><dt className="break-all">{item.reason}</dt><dd className="tabular-nums">{item.count}</dd></div>)}</dl> : <p className="mt-2 text-xs">No recorded reasons.</p>}
                <p className="mt-2 text-xs">Excluded records without a reason: {methodsAudit.exclusionsWithoutReason}</p>
              </>}
            </div>
            {methodsAudit.warnings.length > 0 && (
              <ul role="status" className="mt-3 space-y-1 text-xs text-amber-600 dark:text-amber-400">
                {methodsAudit.warnings.map(warning => <li key={warning}>{warning}</li>)}
              </ul>
            )}
          </section>

          <section className="mb-6 rounded-xl border border-border bg-card p-4 sm:p-5" aria-labelledby="review-screening-heading">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="review-screening-heading" className="text-base font-semibold"><BookOpen size={16} className="mr-2 inline text-primary" />Title and abstract screening</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {methodsAudit.screeningTotalsAvailable ? <>{counts.considered} of {REVIEW_SCREENING_LIMIT} screening records · {counts.included} included · {counts.excluded} excluded · {counts.undecided} undecided. These are workspace counts, not a completed PRISMA flow.</> : 'Screening totals unavailable: the saved log needs correction.'}
                </p>
              </div>
              <Link to="/library" onClick={event => { if (!confirmDiscard()) event.preventDefault(); }} className="text-sm text-primary underline">Open Library</Link>
            </div>
            {methodsAudit.screeningTotalsAvailable && <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Title and abstract screening counts">
              {[{ label: "Screened log", value: counts.considered }, { label: "Included", value: counts.included }, { label: "Excluded", value: counts.excluded }, { label: "Undecided", value: counts.undecided }].map(item => <div key={item.label} className="min-w-0 rounded-xl border border-border bg-background p-3"><dt className="text-xs text-muted-foreground">{item.label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{item.value}</dd></div>)}
            </dl>}
            <div className="mt-4 min-w-0 rounded-xl border border-border bg-background/40 p-4" aria-label="Full-text assessment totals">
              <h3 className="text-sm font-semibold">Full-text assessment</h3>
              <p className="mt-1 text-xs text-muted-foreground">{methodsAudit.screeningTotalsAvailable ? <>Separate researcher-authored decisions for title/abstract included records. {fullTextCounts.eligible} eligible records · {fullTextCounts.included} included · {fullTextCounts.excluded} excluded · {fullTextCounts.not_retrieved} not retrieved · {fullTextCounts.not_assessed} not assessed or incomplete. These are publication records, not unique studies or a PRISMA flow.</> : 'Full-text totals unavailable until the screening log is corrected.'}</p>
              <p className="mt-1 text-xs text-muted-foreground">Read the original full text before recording eligibility. EYLO does not retrieve or verify the full text here.</p>
            </div>
            {methodsAudit.screeningTotalsAvailable ? <>
            <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
              <label className="block text-sm font-medium" htmlFor="review-paper-search">Find a saved publication
                <input id="review-paper-search" type="search" value={screeningQuery} onChange={event => setScreeningQuery(event.target.value)}
                  placeholder="Search title, author, DOI or year" className="mt-2 block min-h-11 w-full rounded-lg border border-border bg-background px-3 text-base" />
              </label>
              <label className="block text-sm font-medium" htmlFor="review-screening-filter">Filter publication list by status
                <select id="review-screening-filter" aria-label="Filter publication list by status" value={screeningFilter} onChange={event => setScreeningFilter(event.target.value)}
                  className="mt-2 block min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm">
                  <option value="all">All saved papers</option>
                  <option value="unscreened">Not screened</option>
                  <option value="undecided">Undecided</option>
                  <option value="include">Included</option>
                  <option value="exclude">Excluded</option>
                </select>
              </label>
            </div>
            <p role="status" className="mt-3 text-xs text-muted-foreground">Showing {visiblePapers.length} of {papers.length} loaded publications, including saved screening sources. Filters change only this list, not your recorded screening decisions. {hasMorePapers ? 'Older Library records are available below.' : 'All saved Library pages have been loaded.'}</p>
            {duplicateCandidates.length > 0 && <aside aria-label="Possible duplicate publications" className="mt-4 rounded-lg border border-amber-500/30 p-3">
              <h3 className="text-sm font-semibold">Possible duplicate publications · {duplicateCandidates.length} DOI groups</h3>
              <p className="mt-1 text-xs text-muted-foreground">Inspect each record yourself; EYLO does not merge or exclude papers automatically. Only loaded records with matching recorded DOIs are grouped.</p>
              <ul className="mt-3 space-y-3">{duplicateCandidates.map(group => <li key={group.doi}>
                <p className="break-all text-xs font-medium">{group.doi}</p>
                <ul className="mt-1 space-y-1">{group.papers.map(paper => <li key={paper.id} className="text-sm">
                  {paper.title || 'Untitled publication'} · {screening.find(record => record.paper_id === paper.id)?.decision || 'Not screened'}
                  {isSafeLiteratureSourceUrl(paper.url) && <> · <a href={paper.url} target="_blank" rel="noopener noreferrer" className="text-primary underline">Inspect source</a></>}
                </li>)}</ul>
              </li>)}</ul>
            </aside>}
            {unavailableScreening.length > 0 && <div role="status" className="mt-4 rounded-lg border border-amber-500/30 p-3 text-sm">
              <p>Some screened publications are unavailable in your Library. Your decisions remain in this protocol. Retry loading, or explicitly remove these entries before saving or exporting.</p>
              <ul className="mt-2 space-y-2">
                {unavailableScreening.map(record => <li key={record.paper_id} className="flex flex-wrap items-center justify-between gap-2">
                  <span>Unavailable publication ({record.paper_id}) · {record.decision}{record.reason ? ` · ${record.reason}` : ''}</span>
                  <button type="button" aria-label={`Remove unavailable publication ${record.paper_id}`} onClick={() => removeScreening(record.paper_id)} className="min-h-11 rounded-lg border border-border px-3 text-sm">Remove from screening log</button>
                </li>)}
              </ul>
            </div>}
            {!papers.length && <div className="mt-4 rounded-lg border border-dashed border-border p-5">
              <p className="text-sm text-muted-foreground">Save scholarly publications to your Library before screening.</p>
              <Link to="/search" onClick={event => { if (!confirmDiscard()) event.preventDefault(); }} className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">Find publications</Link>
            </div>}
            {papers.length > 0 && visiblePapers.length === 0 && <div className="mt-4 rounded-lg border border-dashed border-border p-5 text-sm">
              <p className="text-muted-foreground">No saved papers match these filters. Your recorded decisions have not changed.</p>
              <button type="button" onClick={() => { setScreeningQuery(''); setScreeningFilter('all'); }} className="mt-3 min-h-11 rounded-lg border border-border px-4 font-semibold">Clear filters</button>
            </div>}
            <div className="mt-4 max-h-[min(48rem,65dvh)] space-y-3 overflow-y-auto overscroll-contain" aria-label="Saved publications for screening">
              {visiblePapers.map(paper => {
                const record = screening.find(item => item.paper_id === String(paper.id));
                return (
                  <div key={paper.id} className="min-w-0 rounded-xl border border-border bg-background/40 p-4">
                    <p className="break-words text-sm font-medium">{paper.title || 'Untitled saved publication'}</p>
                    <p className="mt-1 break-words text-xs text-muted-foreground">{[paper.authors, paper.year, paper.doi].filter(Boolean).join(' · ')}</p>
                    {isSafeLiteratureSourceUrl(paper.url) && <a href={paper.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center text-sm text-primary underline">View recorded source</a>}
                    {!record ? (
                      <button type="button" disabled={screening.length >= REVIEW_SCREENING_LIMIT} onClick={() => updateScreening(String(paper.id), {})} className="mt-2 block min-h-11 rounded-lg border border-border px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50">
                        Add to screening log
                      </button>
                    ) : (
                      <div className="mt-3 grid gap-3 lg:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-start">
                        <label className="text-xs font-medium">Decision
                          <select aria-label={`Screening decision for ${paper.title}`} value={record.decision} disabled={Boolean(record.full_text_decision && record.full_text_decision !== 'not_assessed')} onChange={event => updateScreening(String(paper.id), { decision: event.target.value })}
                            className="mt-1 block min-h-11 rounded-lg border border-border bg-background px-2 text-sm">
                            <option value="undecided">Undecided</option>
                            <option value="include">Include</option>
                            <option value="exclude">Exclude</option>
                          </select>
                        </label>
                        <label className="text-xs font-medium">Reason / screening note
                          <input maxLength={500} value={record.reason || ''} onChange={event => updateScreening(String(paper.id), { reason: event.target.value })}
                            placeholder={record.decision === 'exclude' ? 'Required reason for exclusion' : 'Human-reviewed note'}
                            className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm" />
                        </label>
                        <button type="button" onClick={() => removeScreening(String(paper.id))} aria-label={`Remove ${paper.title || 'publication'} from screening log`} className="min-h-11 rounded-lg border border-border px-3 text-sm">Remove</button>
                        {(record.decision === 'include' || record.full_text_decision) && <div className="space-y-2 min-w-0 rounded-xl border border-border bg-background/40 p-4 lg:col-span-3">
                          <label className="block text-xs font-medium">Full-text decision
                            <select aria-label={`Full-text decision for ${paper.title}`} value={record.full_text_decision || 'not_assessed'} disabled={Boolean(record.bias_appraisal || record.data_extraction)} onChange={event => {
                              const next = event.target.value;
                              if (next === 'not_assessed' && record.full_text_reason && !window.confirm('Clear this full-text assessment and its reason?')) return;
                              updateScreening(String(paper.id), { full_text_decision: next, full_text_reason: next === 'not_assessed' ? '' : record.full_text_reason || '' });
                            }} className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-2 text-sm">
                              <option value="not_assessed">Not assessed</option>
                              <option value="include">Include after full-text review</option>
                              <option value="exclude">Exclude after full-text review</option>
                              <option value="not_retrieved">Full text not retrieved</option>
                            </select>
                          </label>
                          {record.full_text_decision && record.full_text_decision !== 'not_assessed' && <label className="block text-xs font-medium">Full-text reason or source location (required)
                            <textarea maxLength={500} rows={2} value={record.full_text_reason || ''} onChange={event => updateScreening(String(paper.id), { full_text_reason: event.target.value })} className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"/>
                          </label>}
                          <p className="text-xs text-muted-foreground">Reset full-text assessment before changing the title/abstract decision. Excluded and not-retrieved records are not included in the editable evidence outline.</p>
                          {(record.full_text_decision === 'include' || record.data_extraction) && <ReviewDataExtraction value={record.data_extraction} canStart={record.decision === 'include' && record.full_text_decision === 'include' && Boolean(record.full_text_reason?.trim())} onChange={value => updateScreening(String(paper.id), { data_extraction: value })} />}
                          {(record.full_text_decision === 'include' || record.bias_appraisal) && <div className="space-y-2 border-t border-border pt-3">
                            <h4 className="text-sm font-semibold">Researcher risk-of-bias appraisal</h4>
                            <p className="text-xs text-muted-foreground">Record your own assessment with the appropriate instrument and version, outcome or result assessed, tool-specific judgment and source locations. EYLO does not administer or score a validated instrument. One appraisal record per publication; document additional outcomes separately.</p>
                            {!record.bias_appraisal ? <button type="button" disabled={!record.full_text_reason?.trim()} onClick={() => updateScreening(String(paper.id), { bias_appraisal: { instrument: '', scope: '', judgment: '', rationale: '' } })} className="min-h-11 rounded-lg border border-border px-3 text-sm disabled:opacity-50">Add appraisal</button> : <>
                              {Object.entries({instrument:'Instrument and version',scope:'Outcome or result assessed',judgment:'Tool-specific judgment',rationale:'Domain judgments, rationale and source locations'}).map(([key,label]) => <label key={key} className="block text-xs font-medium">{label}
                                <textarea rows={key === 'rationale' ? 4 : 2} maxLength={BIAS_APPRAISAL_FIELDS[key]} value={record.bias_appraisal[key] || ''} onChange={event => updateScreening(String(paper.id), {bias_appraisal:{...record.bias_appraisal,[key]:event.target.value}})} className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"/>
                              </label>)}
                              <button type="button" onClick={() => { if (window.confirm('Remove this researcher-authored risk-of-bias appraisal?')) updateScreening(String(paper.id), { bias_appraisal: null }); }} className="min-h-11 rounded-lg border border-border px-3 text-sm">Remove appraisal</button>
                              <p className="text-xs text-muted-foreground">Remove the appraisal before changing full-text eligibility. All four fields are required to save or export.</p>
                            </>}
                          </div>}
                        </div>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {hasMorePapers && <div className="mt-4">
              <button type="button" onClick={loadMorePapers} disabled={loadingMorePapers || loading}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold disabled:opacity-50">
                {loadingMorePapers ? 'Loading older publications…' : 'Load older publications'}
              </button>
            </div>}
            </> : <p role="alert" className="mt-4 text-sm text-muted-foreground">Screening editing is paused because this log is invalid. No stored decisions have been removed. Reload the saved project or contact support to recover a valid log before saving or exporting.</p>}
          </section>

          <div className="mb-8 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4">
            <button type="button" disabled={saving || savePaused || !selectedProject} onClick={save}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              <Save size={16} aria-hidden="true" />{saving ? 'Saving…' : 'Save protocol to project'}
            </button>
            <button type="button" disabled={saving || loadedForUserId !== user?.id || !selectedProject || hasUnsavedChanges || savePaused || !methodsAudit.screeningTotalsAvailable || counts.included === 0 || fullTextCounts.included + fullTextCounts.not_assessed === 0} onClick={startEvidenceOutline}
              aria-describedby="review-outline-help"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-5 text-sm font-semibold text-foreground hover:border-primary/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50">
              <BookOpen size={16} aria-hidden="true" />Prepare editable evidence outline
            </button>
            <button type="button" disabled={saving || !selectedProject} onClick={exportJson}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-5 text-sm font-medium disabled:opacity-50">
              <Download size={16} aria-hidden="true" />Export reproducible JSON
            </button>
            <button type="button" disabled={saving || !selectedProject} onClick={exportScreeningCsv}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-5 text-sm font-medium disabled:opacity-50">
              <Download size={16} aria-hidden="true" />Export screening CSV
            </button>
            <p id="review-outline-help" className="basis-full text-xs leading-5 text-muted-foreground">
              Save a valid protocol with at least one researcher-included publication before preparing a draft. The outline includes recorded source metadata only, excludes full-text exclusions and non-retrieved records, opens unsaved in EYLO Create, and requires your review of the original papers. The CSV includes full-text fields when recorded.
            </p>
            <button type="button" disabled={saving} onClick={() => { if (!saveOperation.current && confirmDiscard()) setAttempt(value => value + 1); }}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm">
              <RefreshCw size={15} aria-hidden="true" />Reload saved records
            </button>
          </div>
        </fieldset>
      )}
    </main>
  );
}

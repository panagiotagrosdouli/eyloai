import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Loader2, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import BrandLogo from '@/components/brand/BrandLogo';
import CanvasDesk from '@/components/canvas/CanvasDesk';
import CanvasPapers from '@/components/canvas/CanvasPapers';
import CanvasReview from '@/components/canvas/CanvasReview';
import LanguageSelect from '@/components/marketing/LanguageSelect';
import ThemeToggle from '@/components/marketing/ThemeToggle';
import SkipToContent from '@/components/SkipToContent';
import { useInterfaceLocale } from '@/hooks/useInterfaceLocale';
import { useAuth } from '@/lib/AuthContext';
import { enoughPaperIndexes } from '@/lib/discovery-source-status.js';
import { CANVAS_COPY } from '@/lib/canvas-copy.mjs';
import { exportCanvas } from '@/lib/canvas-export';
import {
  ANSWER_SCHEMA, MAX_CANVAS_PAPERS, SYNTHESIS_SCHEMA, TOPIC_SCHEMA, answerPrompt, buildDraft, canvasPaper, canvasPapers, canvasSnapshot, checkClaims, checkSynthesis,
  readSnapshot, readableSources, synthesisPrompt, topicAnswer, topicPrompt, topicTerms,
} from '@/lib/canvas-synthesis.mjs';
import { fetchMissingAbstracts, searchAllPapersWithStatus } from '@/lib/eyra-api';
import { compactQuery } from '@/lib/eyra-retrieval-plan.mjs';
import { normalizeDoi } from '@/lib/citation-verification.mjs';
import { fill } from '@/lib/pdf-copy.mjs';
import { openPdf } from '@/lib/pdf-document';
import { buildPassages, matchable } from '@/lib/pdf-evidence.mjs';
import { readReferenceFile } from '@/lib/reference-records.mjs';
import { normalizeCanvasSnapshot } from '@/lib/research-canvas.mjs';
import { saveScholarlyPaper } from '@/lib/research-gap-literature-save.mjs';
import '@/components/canvas/research-canvas.css';

const GUEST_KEY = 'eylo-canvas-guest';
const GUEST_PAPERS = 10;
const SIGN_IN = '/login?from=%2Fresearch-canvas';
const EMPTY = { question: '', query: '', papers: [], chosen: [], synthesis: null, answers: [], draft: '', notes: '', search: {} };
const withoutKey = (value, key) => Object.fromEntries(Object.entries(value).filter(([name]) => name !== key));

function guestWork() {
  try { return readSnapshot(JSON.parse(window.sessionStorage.getItem(GUEST_KEY) || 'null')); } catch { return null; }
}
/** A canvas from the first version keeps its question; its statements move to the notes. */
function openSaved(project, saved) {
  const snapshot = readSnapshot(project.research_canvas);
  if (snapshot) return snapshot;
  const papers = canvasPapers(saved);
  const old = normalizeCanvasSnapshot(project.research_canvas);
  const wanted = new Set(old?.selectedPaperIds);
  return { ...EMPTY, question: old?.question || String(project.goal || project.title || '').slice(0, 500), papers,
    chosen: papers.filter(paper => wanted.has(paper.source_id)).map(paper => paper.id), notes: (old?.claims || []).map(claim => `- ${claim.text}`).join('\n') };
}

export default function ResearchCanvas({ guest = false }) {
  const { user } = useAuth();
  const ownerId = guest ? '' : user?.id || '';
  const { locale } = useInterfaceLocale();
  const copy = CANVAS_COPY[locale] || CANVAS_COPY.en;
  const [params, setParams] = useSearchParams();
  const requested = guest ? '' : params.get('project') || '';
  const [work, setWork] = useState(EMPTY);
  const [pdfs, setPdfs] = useState({});
  const [hidden, setHidden] = useState(0);
  const [reviewed, setReviewed] = useState('');
  const [previousDraft, setPreviousDraft] = useState('');
  const [focus, setFocus] = useState(null);
  const [view, setView] = useState('source');
  const [editing, setEditing] = useState(false);
  const [style, setStyle] = useState('apa');
  const [busy, setBusy] = useState(requested ? 'load' : '');
  const [errors, setErrors] = useState({ search: '', review: '', save: '' });
  const [notice, setNotice] = useState('');
  const [searched, setSearched] = useState(false);
  const [projects, setProjects] = useState([]);
  const [target, setTarget] = useState('');
  const [savedStamp, setSavedStamp] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const version = useRef('');
  const task = useRef(null);
  const openFiles = useRef({});
  const desk = useRef(null);
  openFiles.current = pdfs;

  const { question, query, papers, chosen, synthesis, answers, draft, notes } = work;
  const change = useCallback(patch => setWork(current => ({ ...current, ...(typeof patch === 'function' ? patch(current) : patch) })), []);
  const chosenPapers = useMemo(() => papers.filter(paper => chosen.includes(paper.id)), [papers, chosen]);
  const sources = useMemo(() => readableSources(chosenPapers, pdfs), [chosenPapers, pdfs]);
  const sourceKey = sources.map(paper => paper.id + (pdfs[paper.id] ? '*' : '')).join();
  const stamp = JSON.stringify([question, query, papers.map(paper => paper.id), chosen, synthesis, answers, draft, notes]);
  const dirty = Boolean(question || papers.length || notes) && stamp !== savedStamp;
  const cards = synthesis?.themes.flatMap(theme => theme.claims) || [];

  /** One request at a time. Stopping it, or leaving, discards its result. */
  const run = useCallback(async (name, area, job, failure) => {
    if (task.current) return false;
    const controller = new AbortController();
    task.current = controller;
    setBusy(name); setErrors(current => ({ ...current, [area]: '' }));
    try { await job(controller.signal); return !controller.signal.aborted; }
    catch (cause) { setErrors(current => ({ ...current, [area]: controller.signal.aborted ? copy.stopped : copy.errors[cause?.code] || (cause?.code === 'PLAN_LIMIT_REACHED' ? copy.eyraLimit : failure) })); return false; }
    finally { if (task.current === controller) { task.current = null; setBusy(''); } }
  }, [copy]);

  useEffect(() => () => { task.current?.abort(); Object.values(openFiles.current).forEach(pdf => pdf.close()); }, []);

  const search = useCallback((text, terms = '') => run('search', 'search', async signal => {
    let searchTerms = (terms || (/\p{Script=Greek}/u.test(text) ? compactQuery(text, '') : topicTerms(text))).trim().slice(0, 300);
    let translated = '';
    setNotice('');
    const find = value => searchAllPapersWithStatus(value, { level: 'researcher', goal: 'review', recency: 'balanced', limit: 24, signal });
    // The indexes are mostly English. EYRA translates only what the built-in dictionary cannot.
    const translate = async () => {
      if (!ownerId || terms) return false;
      const answer = await base44.integrations.Core.InvokeLLM({ prompt: topicPrompt(text), response_json_schema: TOPIC_SCHEMA, enable_project_tools: false, expected_user_id: ownerId, signal }).catch(() => null);
      signal.throwIfAborted();
      const words = topicAnswer(answer);
      if (!words || words.toLowerCase() === searchTerms.toLowerCase()) return false;
      searchTerms = words; translated = words;
      return true;
    };
    const foreign = /[^\P{L}\p{Script=Latin}]/u.test(searchTerms);
    if (foreign) await translate();
    let result = await find(searchTerms);
    signal.throwIfAborted();
    if (result.available_source_count && !result.papers.length && !foreign && await translate()) result = await find(searchTerms);
    signal.throwIfAborted();
    if (!result.available_source_count) throw new Error('No index answered');
    const missing = await fetchMissingAbstracts(result.papers, { signal }).catch(() => new Map());
    signal.throwIfAborted();
    const found = canvasPapers(result.papers.map(paper => String(paper.summary || '').trim() ? paper : { ...paper, summary: missing.get(normalizeDoi(paper.doi)) || '' }));
    const shown = guest ? found.slice(0, GUEST_PAPERS) : found;
    setHidden(found.length - shown.length);
    setWork(current => {
      // Papers already chosen, or added by hand, stay when the search changes.
      const kept = current.papers.filter(paper => current.chosen.includes(paper.id) || openFiles.current[paper.id] || paper.source_index === 'Your file');
      return { ...current, question: text, query: searchTerms, papers: canvasPapers([...kept, ...shown]),
        search: { sources: result.source_status.filter(item => item.status === 'available').map(item => item.label), found: found.length, date: new Date().toISOString().slice(0, 10) } };
    });
    const silent = result.source_status.filter(item => item.status !== 'available');
    setNotice([translated ? fill(copy.translated, { words: translated }) : foreign ? copy.useEnglish : '', silent.length && !enoughPaperIndexes(result.source_status) ? fill(copy.partialSearch, { a: result.available_source_count, b: result.source_status.length, names: silent.map(item => item.label).join(', ') }) : ''].filter(Boolean).join(' '));
    setSearched(true);
  }, copy.searchFailed), [copy, guest, ownerId, run]);

  // Work begun before signing in continues after it.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || requested) return;
    started.current = true;
    const earlier = guestWork();
    if (earlier) { setWork({ ...EMPTY, ...earlier }); setSearched(Boolean(earlier.search.found)); }
    if (!guest) { try { window.sessionStorage.removeItem(GUEST_KEY); } catch { /* Storage may be blocked. */ } }
    const asked = (params.get('q') || '').trim().slice(0, 500);
    if (asked) { setParams({}, { replace: true }); change({ question: asked }); void search(asked); }
  }, [change, guest, params, requested, search, setParams]);
  useEffect(() => {
    if (!guest || !started.current) return;
    try { window.sessionStorage.setItem(GUEST_KEY, JSON.stringify(canvasSnapshot(work))); } catch { /* The canvas still works without storage. */ }
  }, [guest, work]);

  useEffect(() => {
    if (!ownerId) return undefined;
    let current = true;
    base44.entities.Project.list('-updated_date', 100, ownerId).then(items => { if (current) setProjects(Array.isArray(items) ? items : []); })
      .catch(() => { if (current) setErrors(value => ({ ...value, save: copy.projectsFailed })); });
    return () => { current = false; };
  }, [ownerId, copy.projectsFailed]);

  useEffect(() => {
    if (!ownerId || !requested || version.current.startsWith(`${requested}|`)) return undefined;
    let current = true;
    setBusy('load');
    Promise.all([base44.entities.Project.get(requested, ownerId), base44.entities.SavedPaper.filter({ project_id: requested }, '-created_date', 100, ownerId)]).then(([project, saved]) => {
      if (!current) return;
      if (project?.id !== requested) throw new Error('Project not verified');
      version.current = `${requested}|${project.updated_date}`;
      const opened = { ...EMPTY, ...openSaved(project, Array.isArray(saved) ? saved : []) };
      setWork(opened); setTarget(requested); setSearched(Boolean(opened.search?.found)); setReviewed(''); setFocus(null); setPreviousDraft('');
      setView(opened.draft ? 'draft' : 'source');
      setSavedStamp(JSON.stringify([opened.question, opened.query, opened.papers.map(paper => paper.id), opened.chosen, opened.synthesis, opened.answers, opened.draft, opened.notes]));
    }).catch(() => { if (current) setErrors(value => ({ ...value, search: copy.loadFailed })); })
      .finally(() => { if (current) setBusy(''); });
    return () => { current = false; };
  }, [ownerId, requested, copy.loadFailed]);

  useEffect(() => {
    if (!dirty || guest) return undefined;
    const warn = event => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, guest]);

  const reveal = () => { if (window.innerWidth < 1180) desk.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); };
  const show = entry => { setFocus(entry); setView('source'); reveal(); };
  const toggle = id => change(current => ({ chosen: current.chosen.includes(id) ? current.chosen.filter(item => item !== id) : [...current.chosen, id] }));

  const addPdf = async (file, paper, signal) => {
    const opened = await openPdf(file, { signal });
    if (signal.aborted || !opened.pages.some(page => !page.scanned)) { await opened.close(); signal.throwIfAborted(); throw Object.assign(new Error('No text'), { code: 'NO_TEXT' }); }
    const start = matchable(opened.pages.slice(0, 2).map(page => page.text).join(' '));
    const title = opened.metadataTitle.length > 12 && /\s/.test(opened.metadataTitle) ? opened.metadataTitle : file.name.replace(/\.pdf$/i, '');
    const known = paper || work.papers.find(item => matchable(item.title).length > 20 && start.includes(matchable(item.title)));
    const record = known || canvasPaper({ title, source_index: 'Your file', source: 'Your file' });
    if (guest) Object.values(openFiles.current).forEach(item => item.close());
    else openFiles.current[record.id]?.close();
    const entry = { ...opened, title: record.title, passages: buildPassages(opened.pages) };
    setPdfs(current => guest ? { [record.id]: entry } : { ...current, [record.id]: entry });
    change(current => ({ papers: current.papers.some(item => item.id === record.id) ? current.papers : [record, ...current.papers].slice(0, MAX_CANVAS_PAPERS), chosen: [...new Set([...current.chosen, record.id])] }));
    setFocus(current => current?.paperId === record.id ? { ...current } : { paperId: record.id, page: 1, quote: '' });
    setView('source');
  };
  const addFiles = list => run('files', 'search', async signal => {
    for (const file of list) {
      if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') { await addPdf(file, null, signal); continue; }
      let records;
      try { records = readReferenceFile(file.name, await file.text()).records; } catch { throw Object.assign(new Error('References'), { code: 'REFERENCES' }); }
      const added = canvasPapers(records.map(record => ({ ...record, summary: record.summary || record.abstract, source_index: 'Your file' })));
      change(current => ({ papers: canvasPapers([...added, ...current.papers]) }));
    }
  }, copy.errors.PDF_BROKEN);
  const removePdf = id => { void pdfs[id]?.close(); setPdfs(current => withoutKey(current, id)); };

  const ask = async (prompt, schema, signal) => {
    const result = await base44.integrations.Core.InvokeLLM({ prompt, response_json_schema: schema, enable_project_tools: false, expected_user_id: ownerId, signal });
    signal.throwIfAborted();
    return result;
  };
  const review = () => run('review', 'review', async signal => {
    const result = checkSynthesis(await ask(synthesisPrompt({ question, sources, pdfs, query }), SYNTHESIS_SCHEMA, signal), sources, pdfs);
    change({ synthesis: result });
    setReviewed(sourceKey);
  }, copy.eyraFailed);
  const askEyra = request => run('ask', 'review', async signal => {
    const result = await ask(answerPrompt({ question, request, sources, pdfs, query }), ANSWER_SCHEMA, signal);
    const claims = result?.answered === false ? [] : checkClaims(result?.claims, sources, pdfs);
    change(current => ({ answers: [...current.answers, { request, claims }].slice(-10) }));
  }, copy.eyraFailed);
  const removeClaim = (themeIndex, index) => change(current => ({ synthesis: { ...current.synthesis,
    themes: current.synthesis.themes.map((theme, position) => position === themeIndex ? { ...theme, claims: theme.claims.filter((_, item) => item !== index) } : theme).filter(theme => theme.claims.length) } }));
  const addClaim = (title, claim) => change(current => {
    const themes = current.synthesis?.themes || [];
    const existing = themes.some(theme => theme.title === title);
    return { synthesis: { gaps: current.synthesis?.gaps || [], themes: existing ? themes.map(theme => theme.title === title ? { ...theme, claims: [...theme.claims, claim] } : theme) : [...themes, { title, claims: [claim] }] } };
  });
  const write = () => {
    const cited = new Set([...cards.flatMap(claim => claim.evidence.map(entry => entry.paperId)), ...synthesis.gaps.flatMap(gap => gap.paperIds)]);
    const read = papers.filter(paper => cited.has(paper.id) || sources.some(source => source.id === paper.id));
    if (draft) setPreviousDraft(draft);
    change({ draft: buildDraft({ question, synthesis, papers: read, search: work.search, pdfs }) });
    setEditing(false); setView('draft');
  };

  const save = () => run('save', 'save', async signal => {
    const snapshot = canvasSnapshot(work);
    const title = question.trim().slice(0, 200) || copy.title;
    let saved;
    setSavedNotice('');
    try {
      if (target) {
        const known = version.current.startsWith(`${target}|`) ? version.current.slice(target.length + 1) : projects.find(item => item.id === target)?.updated_date;
        saved = await base44.entities.Project.updateIfUnchanged(target, { research_canvas: snapshot }, known, ownerId);
      } else saved = await base44.entities.Project.create({ title, goal: question, status: 'active', research_canvas: snapshot }, ownerId);
    } catch (cause) {
      if (cause?.code === 'ENTITY_CONFLICT') throw Object.assign(new Error('Conflict'), { code: 'CANVAS_CONFLICT' });
      throw cause;
    }
    signal.throwIfAborted();
    if (!saved?.id || (target && saved.id !== target)) throw new Error('Save not verified');
    version.current = `${saved.id}|${saved.updated_date}`;
    setTarget(saved.id); setSavedStamp(stamp);
    setProjects(current => [saved, ...current.filter(item => item.id !== saved.id)]);
    setParams({ project: saved.id }, { replace: true });
    let elsewhere = 0;
    for (const paper of chosenPapers) {
      try { await saveScholarlyPaper({ entities: base44.entities, paper: { ...paper, id: paper.source_id || `canvas:${paper.id}` }, project: saved, expectedOwnerId: ownerId }); }
      catch (cause) { if (cause?.code !== 'PAPER_PROJECT_CONFLICT') throw cause; elsewhere += 1; }
    }
    setSavedNotice([fill(copy.saved, { name: saved.title || title }) + '.', copy.privateNote, elsewhere ? fill(copy.savedConflict, { n: elsewhere }) : ''].filter(Boolean).join(' '));
  }, copy.saveFailed);
  const exportAs = format => run('export', 'save', () => exportCanvas(format, { draft, papers: draft && !['bib', 'ris'].includes(format) ? papers : chosenPapers, question, style }), copy.exportFailed);

  const withCanvas = projects.filter(project => project.research_canvas && project.id !== target);
  const targets = projects.filter(project => !project.research_canvas || project.id === target);
  const progress = [chosen.length > 0, Boolean(synthesis?.themes.length), Boolean(draft), Boolean(draft) && !dirty];
  const anchors = ['canvas-papers', 'canvas-review', 'canvas-desk', 'canvas-finish'];
  const goTo = index => { if (index === 2) setView('draft'); document.getElementById(anchors[index])?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  const body = <div lang={locale} className="research-canvas" id={guest ? 'main-content' : undefined} tabIndex={guest ? -1 : undefined}>
    <div className="canvas-top">
      <div className="canvas-title"><h1>{copy.title}</h1>
        {withCanvas.length > 0 && <label className="canvas-open">{copy.openProject}<select value="" disabled={Boolean(busy)} onChange={event => { if (event.target.value && (!dirty || window.confirm(`${copy.unsaved}. ${copy.openProject}?`))) setParams({ project: event.target.value }); }}><option value="">…</option>{withCanvas.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}</select></label>}
      </div>
      <form className="canvas-question" onSubmit={event => { event.preventDefault(); if (question.trim()) void search(question.trim()); }}>
        <label htmlFor="research-question">{copy.question}</label>
        <div><textarea id="research-question" rows={1} maxLength={500} value={question} placeholder={copy.placeholder} onChange={event => change({ question: event.target.value })} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form.requestSubmit(); } }} />
          <button type="submit" className="canvas-main" disabled={Boolean(busy) || !question.trim()}>{busy === 'search' ? <Loader2 size={18} aria-hidden="true" /> : <Search size={18} aria-hidden="true" />}{busy === 'search' ? copy.finding : copy.find}</button></div>
      </form>
      {errors.search && <p role="alert" className="canvas-error">{errors.search}</p>}
      <ol className="canvas-progress" aria-label={copy.stepsLabel}>{copy.steps.map((name, index) => <li key={name} data-done={progress[index]}><button type="button" onClick={() => goTo(index)}>{name}{progress[index] && <span className="sr-only"> ({copy.done})</span>}</button></li>)}</ol>
    </div>
    {busy === 'load' ? <p role="status" className="canvas-empty">{copy.loading}</p> : <>
      <div className="canvas-grid">
        <CanvasPapers copy={copy} papers={papers} chosen={chosen} pdfs={pdfs} query={query} hidden={hidden} busy={Boolean(busy)} notice={notice} searched={searched} readingId={view === 'source' ? focus?.paperId : ''}
          onQuery={value => change({ query: value })} onSearch={() => search(question.trim() || query.trim(), query)} onToggle={toggle} onRead={id => show({ paperId: id, page: pdfs[id] ? 1 : 0, quote: '' })} onFiles={addFiles} signInHref={guest ? SIGN_IN : ''} SignIn={Link} />
        <CanvasReview copy={copy} papers={papers} chosenCount={chosen.length} readable={sources.length} synthesis={synthesis} answers={answers} stale={Boolean(synthesis && reviewed && reviewed !== sourceKey)} busy={busy} error={errors.review} focus={focus}
          onBuild={review} onStop={() => task.current?.abort()} onShow={show} onRemove={removeClaim} onAsk={askEyra} onAdd={addClaim} signInHref={guest ? SIGN_IN : ''} SignIn={Link} />
        <div ref={desk} className="canvas-middle"><CanvasDesk copy={copy} view={view} onView={setView} papers={papers} chosen={chosen} pdfs={pdfs} focus={focus} query={query} draft={draft} editing={editing} previous={previousDraft} style={style} canDraft={cards.length > 0} busy={Boolean(busy)}
          onEditing={setEditing} onDraft={value => change({ draft: value })} onWrite={write} onRestore={() => { change({ draft: previousDraft }); setPreviousDraft(draft); }} onStyle={setStyle} onShow={show} onPage={page => setFocus(current => ({ paperId: current.paperId, page, quote: '' }))}
          onAddPdf={(file, paper) => run('files', 'search', signal => addPdf(file, paper, signal), copy.errors.PDF_BROKEN)} onRemovePdf={removePdf} /></div>
      </div>
      <footer id="canvas-finish" className="canvas-finish">
        <div className="canvas-notes"><label htmlFor="canvas-notes">{copy.notes}</label><textarea id="canvas-notes" rows={3} maxLength={20000} value={notes} placeholder={copy.notesHint} onChange={event => change({ notes: event.target.value })} /></div>
        {guest ? <div className="canvas-signin"><p>{copy.signInSave}</p><Link to={SIGN_IN} className="canvas-main">{copy.signIn}</Link></div> : <div className="canvas-keep">
          <div className="canvas-actions"><label>{copy.saveIn}<select value={target} disabled={Boolean(busy)} onChange={event => { setTarget(event.target.value); setSavedStamp(''); setSavedNotice(''); }}><option value="">{copy.newProject}</option>{targets.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}</select></label>
            <button type="button" className="canvas-main" disabled={Boolean(busy) || !dirty} onClick={save}>{busy === 'save' && <Loader2 size={17} aria-hidden="true" />}{busy === 'save' ? copy.saving : copy.save}</button></div>
          <p role="status" className="canvas-hint">{dirty ? copy.unsaved : savedNotice}</p>
          <div className="canvas-export" role="group" aria-label={copy.export}><span>{copy.export}</span>
            {[['docx', copy.word], ['pdf', copy.pdf], ['md', copy.markdown]].map(([id, label]) => <button key={id} type="button" disabled={!draft || Boolean(busy)} onClick={() => exportAs(id)}>{label}</button>)}
            {[['bib', copy.bibtex], ['ris', copy.zotero]].map(([id, label]) => <button key={id} type="button" disabled={!chosen.length || Boolean(busy)} onClick={() => exportAs(id)}>{label}</button>)}</div>
          {errors.save && <p role="alert" className="canvas-error">{errors.save}</p>}
        </div>}
      </footer>
    </>}
  </div>;

  if (!guest) return body;
  return <main className="eylo-company canvas-public">
    <SkipToContent />
    <div className="canvas-public-bar"><Link to="/" aria-label="EYLO"><ArrowLeft size={16} aria-hidden="true" /><BrandLogo brand="eylo" size="nav" priority /></Link><div><LanguageSelect className="is-compact" /><ThemeToggle /><Link to={SIGN_IN} className="canvas-quiet">{copy.signIn}</Link></div></div>
    {body}
  </main>;
}

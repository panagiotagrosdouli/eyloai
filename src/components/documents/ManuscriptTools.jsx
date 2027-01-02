import { EYRA_REPLY_TIMEOUT_MS } from '@/lib/eyra-reply-timeout.mjs';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, BookMarked, FileDown, Loader2, Plus, Quote, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useInterfaceLocale } from '@/hooks/useInterfaceLocale';
import { MANUSCRIPT_EL } from '@/lib/manuscript-copy.mjs';
import { getUsableSession } from '@/lib/supabaseClient';
import { fetchCitationMetadata } from '@/lib/citation-metadata';
import {
  CITATION_STYLES, checkSectionDraft, citationKey, citationRecord, citedKeys, compileManuscript, manuscriptMarkdown, sectionDraftPrompt,
} from '@/lib/paper-citations.mjs';
import { manuscriptHtml, manuscriptLatex } from '@/lib/manuscript-export.mjs';
import { toBibTeX } from '@/utils/citation-export';

const PAGE = 200;
const MAX_PAGES = 10;
const MAX_DRAFT_SOURCES = 8;
const NONE = [];
const STYLE_KEY = 'eylo:citation-style';
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50';

function storedStyle() {
  try {
    const value = localStorage.getItem(STYLE_KEY);
    return CITATION_STYLES.some(style => style.id === value) ? value : 'apa';
  } catch { return 'apa'; }
}

function download(content, filename, type) {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Reference text holds only *italic* markers; render those without an HTML parser. */
function ReferenceText({ value }) {
  return value.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).map((part, index) => /^\*\*[^*]+\*\*$/.test(part) ? <strong key={index}>{part.slice(2, -2)}</strong> : /^\*[^*]+\*$/.test(part) ? <em key={index}>{part.slice(1, -1)}</em> : part);
}

/**
 * Cite-while-you-write for the document editor. The draft stores library keys;
 * this panel shows and exports the formatted citations and reference list.
 */
export default function ManuscriptTools({ ownerId, body, name, disabled, onInsert, extraPapers = NONE, onCite = undefined }) {
  const { locale } = useInterfaceLocale();
  const t = useCallback((text, values = {}) => ((locale === 'el' && MANUSCRIPT_EL[text]) || text).replace(/\{(\w+)\}/g, (whole, key) => values[key] ?? whole), [locale]);
  const [library, setPapers] = useState([]);
  // A shared document also carries the papers its other authors cited.
  const papers = useMemo(() => {
    const own = new Set(library.map(paper => paper.id));
    return [...library, ...extraPapers.filter(paper => !own.has(paper.id)).map(paper => ({ ...paper, shared: true }))];
  }, [library, extraPapers]);
  const [state, setState] = useState('loading');
  const [complete, setComplete] = useState(true);
  const [query, setQuery] = useState('');
  const [style, setStyle] = useState(storedStyle);
  const [chosen, setChosen] = useState([]);
  const [message, setMessage] = useState('');
  const [exporting, setExporting] = useState(false);
  const [section, setSection] = useState('Introduction');
  const [notes, setNotes] = useState('');
  const [drafting, setDrafting] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState('');
  const alive = useRef(true);
  const lookups = useRef(new Set());
  const draftRequest = useRef(null);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const all = [];
      let more = true;
      for (let page = 0; more && page < MAX_PAGES; page += 1) {
        const result = await base44.entities.SavedPaper.listPage('-created_date', PAGE, all.length, ownerId);
        if (!alive.current) return;
        all.push(...result.items);
        more = result.hasMore && result.items.length > 0;
      }
      setPapers(all);
      setComplete(!more);
      setState('ready');
    } catch {
      if (alive.current) setState('failed');
    }
  }, [ownerId]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => { alive.current = false; draftRequest.current?.abort(); };
  }, [load]);

  const compiled = useMemo(() => compileManuscript(body, papers, style), [body, papers, style]);

  // Indexes often omit volume, pages and some authors. Ask Crossref once for
  // each cited DOI and keep its answer on the private library record.
  const completeDetails = useCallback(async list => {
    const pending = list.filter(paper => paper.doi && !paper.shared && !paper.citation_metadata && !lookups.current.has(paper.id));
    for (const paper of pending) {
      lookups.current.add(paper.id);
      const metadata = await fetchCitationMetadata(paper.doi).catch(() => null);
      if (!alive.current) return;
      if (!metadata) continue;
      setPapers(current => current.map(item => item.id === paper.id ? { ...item, citation_metadata: metadata } : item));
      onCite?.([{ ...paper, citation_metadata: metadata }]);
      // The formatted reference works without this write; it only saves a later lookup.
      await base44.entities.SavedPaper.update(paper.id, { citation_metadata: metadata }, ownerId).catch(() => {});
    }
  }, [ownerId, onCite]);

  useEffect(() => {
    if (state !== 'ready') return undefined;
    const suffixes = new Set(citedKeys(body).map(key => key.slice(-8)));
    const timer = window.setTimeout(() => void completeDetails(papers.filter(paper => suffixes.has(citationKey(paper).slice(-8)))), 600);
    return () => window.clearTimeout(timer);
  }, [body, papers, state, completeDetails]);

  const matches = useMemo(() => {
    const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return papers.filter(paper => {
      const haystack = `${paper.title || ''} ${paper.authors || ''} ${paper.year || ''} ${paper.doi || ''}`.toLocaleLowerCase();
      return words.every(word => haystack.includes(word));
    });
  }, [papers, query]);

  const chooseStyle = value => {
    setStyle(value);
    try { localStorage.setItem(STYLE_KEY, value); } catch { /* Preference only. */ }
  };
  const toggle = id => setChosen(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  const selected = chosen.map(id => papers.find(paper => paper.id === id)).filter(Boolean);
  const cite = list => {
    const keys = list.map(citationKey).filter(Boolean);
    if (!keys.length) return;
    onCite?.(list);
    onInsert(`[${keys.map(key => `@${key}`).join('; ')}]`);
    setMessage(keys.length === 1 ? t('Citation added at the cursor.') : t('{n} citations added at the cursor.', { n: keys.length }));
    setChosen([]);
  };

  const filename = extension => `${String(name || 'paper').replace(/\.md$/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 120) || 'paper'}.${extension}`;
  const exportPaper = async format => {
    setMessage('');
    setExporting(true);
    try {
      if (format === 'docx') {
        const { createManuscriptDocx } = await import('@/lib/manuscript-docx.mjs');
        download(await createManuscriptDocx(compiled), filename('docx'));
      } else if (format === 'tex') {
        const base = filename('tex').replace(/\.tex$/, '').normalize('NFKD').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'paper';
        download(manuscriptLatex(body, compiled, base), `${base}.tex`, 'application/x-tex;charset=utf-8');
        if (compiled.references.length) download(toBibTeX(compiled.references.map(item => item.paper), { keyFor: citationKey }), `${base}.bib`, 'application/x-bibtex;charset=utf-8');
      } else if (format === 'pdf') {
        const frame = document.createElement('iframe');
        frame.title = 'Print preview'; frame.setAttribute('sandbox', 'allow-same-origin allow-modals'); frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
        frame.srcdoc = manuscriptHtml(compiled, { title: filename('pdf').replace(/\.pdf$/, ''), language: /\p{Script=Greek}/u.test(body) ? 'el' : 'en' });
        await new Promise(resolve => { frame.onload = resolve; document.body.append(frame); });
        frame.contentWindow.addEventListener('afterprint', () => frame.remove(), { once: true });
        frame.contentWindow.print();
      } else if (format === 'md') download(manuscriptMarkdown(compiled), filename('formatted.md'), 'text/markdown;charset=utf-8');
      else download(toBibTeX(compiled.references.map(item => item.paper), { keyFor: citationKey }), filename('bib'), 'application/x-bibtex;charset=utf-8');
      if (alive.current) setMessage(t(compiled.unresolved.length || compiled.malformed.length ? 'Exported. Some citations could not be matched and were left as they are.' : 'Exported.'));
    } catch {
      if (alive.current) setMessage(t('The file could not be created. Your draft is unchanged.'));
    } finally {
      if (alive.current) setExporting(false);
    }
  };

  const draftSection = async () => {
    if (draftRequest.current || !selected.length || selected.length > MAX_DRAFT_SOURCES) return;
    const controller = new AbortController();
    draftRequest.current = controller;
    const timer = window.setTimeout(() => controller.abort(), EYRA_REPLY_TIMEOUT_MS);
    setDrafting(true); setDraft(''); setDraftError('');
    try {
      const session = await getUsableSession({ required: true, validate: true, expectedUserId: ownerId });
      if (session.user.id !== ownerId || controller.signal.aborted) return;
      const answer = await base44.integrations.Core.InvokeLLM({
        prompt: sectionDraftPrompt({ section, notes, papers: selected }),
        latest_user_request: 'Draft a section of my paper from the sources I selected.',
        enable_project_tools: false, stream: false, expected_user_id: ownerId, signal: controller.signal,
      });
      if (!alive.current || controller.signal.aborted) return;
      setDraft(checkSectionDraft(typeof answer === 'string' ? answer : answer?.text, selected).draft);
    } catch (failure) {
      if (alive.current) setDraftError(t(controller.signal.aborted ? 'Drafting was cancelled or took too long.' : failure?.message || 'EYRA is unavailable. Try again.'));
    } finally {
      window.clearTimeout(timer);
      draftRequest.current = null;
      if (alive.current) setDrafting(false);
    }
  };

  return (
    <section lang={locale} aria-labelledby="manuscript-tools-heading" className="mt-5 min-w-0 rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="manuscript-tools-heading" className="flex items-center gap-2 text-lg font-semibold"><BookMarked size={18} className="text-primary" aria-hidden="true" />{t('Citations and references')}</h2>
          <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">{t('Cite papers from your Library. The reference list is written for you.')}</p>
        </div>
        <label className="text-xs font-semibold text-muted-foreground">{t('Citation style')}
          <select value={style} onChange={event => chooseStyle(event.target.value)} className="mt-1 block min-h-11 rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground">
            {CITATION_STYLES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor="cite-search" className="text-sm font-semibold">{t('Your Library')}</label>
          <div className="relative mt-2">
            <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input id="cite-search" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t('Title, author or year')} className="min-h-11 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm text-foreground" />
          </div>
          {state === 'loading' && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={15} className="motion-safe:animate-spin" aria-hidden="true" />{t('Loading your papers…')}</p>}
          {state === 'failed' && <p role="alert" className="mt-3 text-sm">{t('Your Library could not be loaded.')} <button type="button" onClick={() => void load()} className="min-h-11 font-semibold text-primary underline">{t('Try again')}</button></p>}
          {state === 'ready' && !papers.length && <p className="mt-3 text-sm leading-6 text-muted-foreground">{t('You have no saved papers yet.')} <Link to="/search" className="font-semibold text-primary underline">{t('Find papers')}</Link> {t('and save the ones you want to cite.')}</p>}
          {state === 'ready' && papers.length > 0 && !matches.length && <p className="mt-3 text-sm text-muted-foreground">{t('No saved paper matches that search.')}</p>}
          {matches.length > 0 && <ul className="mt-3 max-h-80 divide-y divide-border overflow-y-auto overscroll-contain rounded-lg border border-border">
            {matches.slice(0, 60).map(paper => {
              const record = citationRecord(paper);
              const who = !record.authors.length ? t('Author not recorded') : record.authors.length === 2 ? `${record.authors[0].family} and ${record.authors[1].family}` : `${record.authors[0].family}${record.authors.length > 2 ? ' et al.' : ''}`;
              const retracted = paper.is_retracted === true || paper.publication_status === 'retracted';
              return <li key={paper.id} className="flex items-start gap-2 p-2.5">
                <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-start gap-3 py-1">
                  <input type="checkbox" checked={chosen.includes(paper.id)} onChange={() => toggle(paper.id)} className="mt-1 h-4 w-4 shrink-0 accent-primary" />
                  <span className="min-w-0 text-sm leading-5"><span className="line-clamp-2 break-words font-medium">{paper.title}</span><span className="text-xs text-muted-foreground">{who}, {record.year || t('no year')}</span>{retracted && <span className="ml-2 text-xs font-semibold text-destructive">{t('Retracted')}</span>}</span>
                </label>
                <button type="button" disabled={disabled} onClick={() => cite([paper])} aria-label={`${t('Cite')} ${paper.title}`} className={`${button} shrink-0`}><Quote size={14} aria-hidden="true" />{t('Cite')}</button>
              </li>;
            })}
          </ul>}
          {matches.length > 60 && <p className="mt-2 text-xs text-muted-foreground">{t('Showing 60 of {n}. Search to narrow the list.', { n: matches.length })}</p>}
          {state === 'ready' && !complete && <p className="mt-2 text-xs text-muted-foreground">{t('Your 2,000 most recent papers are shown.')}</p>}
          {chosen.length > 1 && <button type="button" disabled={disabled} onClick={() => cite(selected)} className={`${button} mt-3`}><Quote size={14} aria-hidden="true" />{t('Cite {n} together', { n: chosen.length })}</button>}
          <p role="status" aria-live="polite" className="mt-2 min-h-5 text-xs text-muted-foreground">{message}</p>
        </div>

        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{compiled.heading} <span className="font-normal text-muted-foreground">({compiled.references.length})</span></h3>
          {compiled.references.length
            ? <ol className="mt-2 max-h-80 space-y-3 overflow-y-auto overscroll-contain rounded-lg border border-border bg-background p-4 text-sm leading-6">
              {compiled.references.map(item => <li key={item.key} className="break-words pl-6 -indent-6">{item.number !== null && (style === 'ieee' ? `[${item.number}] ` : `${item.number}. `)}<ReferenceText value={item.text} /></li>)}
            </ol>
            : <p className="mt-2 rounded-lg border border-dashed border-border p-4 text-sm leading-6 text-muted-foreground">{t('Place the cursor in your text and choose Cite. The paper appears here in the style you picked.')}</p>}
          {state === 'ready' && (compiled.issues.length > 0 || compiled.unresolved.length > 0 || compiled.malformed.length > 0) && <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
            <p className="flex items-center gap-2 font-semibold"><AlertTriangle size={15} aria-hidden="true" />{t('Check before you submit')}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {compiled.issues.map(issue => <li key={issue.key + issue.message} className={issue.severity === 'high' ? 'font-semibold text-destructive' : ''}>{issue.missing ? t('"{title}" has no {missing} on record.', { title: issue.title, missing: issue.missing.map(item => t(item)).join(', ') }) : t('"{title}" is marked as retracted.', { title: issue.title })}</li>)}
              {compiled.unresolved.map(key => <li key={key}>{t('No saved paper matches')} <code className="break-all">@{key}</code>.</li>)}
              {compiled.malformed.map(item => <li key={item}>{t('This citation is not readable:')} <code className="break-all">{item}</code></li>)}
            </ul>
          </div>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={disabled || exporting || state !== 'ready'} onClick={() => void exportPaper('docx')} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{exporting ? <Loader2 size={15} className="motion-safe:animate-spin" aria-hidden="true" /> : <FileDown size={15} aria-hidden="true" />}{t('Export to Word')}</button>
            <button type="button" disabled={disabled || exporting || state !== 'ready'} onClick={() => void exportPaper('md')} className={button}>{t('Formatted Markdown')}</button>
            <button type="button" disabled={disabled || exporting || !compiled.references.length} onClick={() => void exportPaper('bib')} className={button}>BibTeX</button>
            <button type="button" disabled={disabled || exporting || state !== 'ready'} onClick={() => void exportPaper('tex')} className={button}>LaTeX</button>
            <button type="button" disabled={disabled || exporting || state !== 'ready'} onClick={() => void exportPaper('pdf')} className={button}>{t('Print or save as PDF')}</button>
          </div>
        </div>
      </div>

      <details className="mt-6 border-t border-border pt-4">
        <summary className="cursor-pointer py-3 text-sm font-semibold">{t('Draft a section with EYRA')}</summary>
        <div className="mt-2 grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <p className="text-sm leading-6 text-muted-foreground">{t('Tick up to 8 papers above. EYRA reads their saved abstracts, not the full papers, and may cite only those.')}</p>
            <label className="block text-xs font-semibold text-muted-foreground">{t('Section')}
              <select value={section} onChange={event => setSection(event.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground">
                {['Abstract', 'Introduction', 'Related work', 'Methods', 'Discussion', 'Conclusion'].map(item => <option key={item} value={item}>{t(item)}</option>)}
              </select>
            </label>
            <label className="block text-xs font-semibold text-muted-foreground">{t('Your notes')}
              <textarea value={notes} onChange={event => setNotes(event.target.value)} maxLength={3000} rows={4} placeholder={t('Your question, your argument, what you did or found')} className="mt-1 w-full rounded-lg border border-border bg-background p-3 text-sm leading-6 text-foreground" />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={drafting || !selected.length || selected.length > MAX_DRAFT_SOURCES} onClick={() => void draftSection()} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{drafting && <Loader2 size={15} className="motion-safe:animate-spin" aria-hidden="true" />}{t(drafting ? 'Drafting…' : 'Draft section')}</button>
              {drafting && <button type="button" onClick={() => draftRequest.current?.abort()} className={button}>{t('Cancel')}</button>}
              <span className="text-xs text-muted-foreground">{t('{n} selected. Your notes and these abstracts are sent to EYRA.', { n: selected.length })}</span>
            </div>
            {draftError && <p role="alert" className="text-sm text-destructive">{draftError}</p>}
          </div>
          {draft && <div className="min-w-0 rounded-lg border border-border bg-background p-4">
            <p className="text-xs font-semibold text-muted-foreground">{t('Draft. Check every claim against the paper it cites.')}</p>
            <p className="mt-2 max-h-80 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-6">{compileManuscript(draft, papers, style).text}</p>
            <button type="button" disabled={disabled} onClick={() => { onInsert(`\n\n${draft}\n\n`); setDraft(''); setMessage(t('Draft added at the cursor.')); }} className={`${button} mt-3`}><Plus size={14} aria-hidden="true" />{t('Insert into my paper')}</button>
          </div>}
        </div>
      </details>
    </section>
  );
}

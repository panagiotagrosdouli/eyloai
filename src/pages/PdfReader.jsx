import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, CircleHelp, FileText, FileUp, Lightbulb, Loader2, Quote, ScanText, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import PdfPage from '@/components/documents/PdfPage';
import { useInterfaceLocale } from '@/hooks/useInterfaceLocale';
import { useAuth } from '@/lib/AuthContext';
import { normalizeNote } from '@/lib/notes-domain.mjs';
import { fill, PDF_COPY } from '@/lib/pdf-copy.mjs';
import {
  ANSWER_SCHEMA, EXTRACTION_FIELDS, EXTRACTION_SCHEMA, PDF_LIMITS, TERMS_SCHEMA, answerPrompt, buildPassages, comparisonCsv, extractionMarkdown, extractionPassages,
  extractionPrompt, needsSearchTerms, pageRanges, selectPassages, termsPrompt, verifyExtraction, verifyPoints,
} from '@/lib/pdf-evidence.mjs';
import { openPdf, recognisePages } from '@/lib/pdf-document';
import { supabase } from '@/lib/supabaseClient';
import { createEyloFilesService } from '@/services/eylo-files.mjs';

const files = createEyloFilesService(supabase);
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-secondary disabled:opacity-50';
const main = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50';
const Spinner = () => <Loader2 size={16} className="motion-safe:animate-spin" aria-hidden="true" />;

function save(content, name, type) {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const anchor = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const STATUS_STYLE = {
  confirmed: ['border-emerald-600/40 text-emerald-800 dark:text-emerald-300', Check],
  inference: ['border-sky-600/40 text-sky-800 dark:text-sky-300', Lightbulb],
  hypothesis: ['border-violet-600/40 text-violet-800 dark:text-violet-300', CircleHelp],
  unconfirmed: ['border-destructive/50 text-destructive', AlertTriangle],
};

function Points({ points, copy, onShow }) {
  return <ul className="space-y-4">
    {points.map((item, index) => {
      const [style, Icon] = STATUS_STYLE[item.status];
      return <li key={index} className="min-w-0">
        <p translate="no" className={`break-words text-sm leading-6 ${item.status === 'unconfirmed' ? 'text-muted-foreground line-through decoration-destructive/60' : ''}`}>{item.text}</p>
        {item.quote && <blockquote translate="no" className="mt-1.5 flex gap-2 break-words rounded-lg bg-secondary/50 px-3 py-2 text-sm leading-6 text-muted-foreground"><Quote size={14} className="mt-1 shrink-0" aria-hidden="true" />{item.quote}</blockquote>}
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${style}`}><Icon size={12} aria-hidden="true" />{copy[item.status]}</span>
          {item.page > 0 && <button type="button" onClick={() => onShow(item.page, item.quote)} className="min-h-11 px-1 text-sm font-semibold text-primary underline underline-offset-4">{fill(copy.goTo, { n: item.page })}</button>}
        </div>
        {item.status === 'unconfirmed' && <p className="mt-1 text-xs leading-5 text-destructive">{copy.unconfirmedHelp}</p>}
        {item.stray && <p className="mt-1 text-xs leading-5 text-amber-800 dark:text-amber-300">{fill(copy.stray, { n: item.stray.join(', ') })}</p>}
      </li>;
    })}
  </ul>;
}

export default function PdfReader() {
  const { user } = useAuth();
  return user?.id ? <OwnedReader key={user.id} ownerId={user.id} /> : null;
}

function OwnedReader({ ownerId }) {
  const { locale } = useInterfaceLocale();
  const copy = PDF_COPY[locale] || PDF_COPY.en;
  const [searchParams] = useSearchParams();
  const requested = searchParams.get('file') || '';
  const [documents, setDocuments] = useState([]);
  const [activeId, setActiveId] = useState('');
  const [view, setView] = useState({ page: 1, quote: '' });
  const [tab, setTab] = useState('ask');
  const [saved, setSaved] = useState({ state: 'loading', items: [] });
  const [busy, setBusy] = useState('');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [question, setQuestion] = useState('');
  const [noteState, setNoteState] = useState('');
  const task = useRef(null);
  const openDocuments = useRef([]);
  const input = useRef(null);
  const reader = useRef(null);
  const active = documents.find(item => item.id === activeId) || null;
  openDocuments.current = documents;

  useEffect(() => () => { task.current?.abort(); openDocuments.current.forEach(item => item.close()); }, []);
  const patch = useCallback((id, change) => setDocuments(current => current.map(item => item.id === id ? { ...item, ...(typeof change === 'function' ? change(item) : change) } : item)), []);

  /** One job at a time. Stopping it, or leaving the page, discards its result. */
  const run = useCallback(async (name, job, failure = '') => {
    if (task.current) return;
    const controller = new AbortController();
    task.current = controller;
    setBusy(name); setError(''); setProgress('');
    try { await job(controller.signal); }
    catch (cause) { setError(controller.signal.aborted ? copy.stopped : copy.errors[cause?.code] || failure || copy.failed); }
    finally { if (task.current === controller) { task.current = null; setBusy(''); setProgress(''); } }
  }, [copy]);

  const add = useCallback(async (blob, { name, fileId = '' }, signal) => {
    if (openDocuments.current.length >= PDF_LIMITS.documents) throw Object.assign(new Error(copy.limit), { code: 'LIMIT' });
    setProgress(copy.opening);
    const opened = await openPdf(blob, { signal, onProgress: (a, b) => setProgress(fill(copy.reading, { a, b })) });
    if (signal.aborted) { await opened.close(); return; }
    const title = opened.metadataTitle.length > 12 && /\s/.test(opened.metadataTitle) ? opened.metadataTitle : name.replace(/\.pdf$/i, '');
    const item = { ...opened, id: crypto.randomUUID(), title, name, fileId, blob: fileId ? null : blob, exchanges: [], extraction: null, ocr: '' };
    setDocuments(current => [...current, item]);
    setActiveId(item.id); setView({ page: 1, quote: '' });
  }, [copy]);

  const openStored = useCallback((fileId) => run('open', async signal => {
    const file = await files.get(fileId, ownerId);
    const version = file.versions.find(item => item.mime_type === 'application/pdf');
    if (!version) throw Object.assign(new Error('Not a PDF'), { code: 'PDF_TYPE' });
    await add(await files.download(version, ownerId), { name: file.name, fileId }, signal);
  }, copy.errors.PDF_BROKEN), [add, copy, ownerId, run]);

  useEffect(() => {
    let current = true;
    files.list({ expectedOwnerId: ownerId })
      .then(items => { if (current) setSaved({ state: 'ready', items: items.filter(item => item.mime_type === 'application/pdf') }); })
      .catch(() => { if (current) setSaved({ state: 'failed', items: [] }); });
    return () => { current = false; };
  }, [ownerId]);
  const openedRequest = useRef('');
  useEffect(() => {
    if (!requested || openedRequest.current === requested) return;
    openedRequest.current = requested;
    void openStored(requested);
  }, [requested, openStored]);

  const choose = file => { if (file) void run('open', signal => add(file, { name: file.name }, signal), copy.errors.PDF_BROKEN); };
  const close = item => {
    void item.close();
    const rest = documents.filter(other => other.id !== item.id);
    setDocuments(rest);
    if (activeId === item.id) { setActiveId(rest[0]?.id || ''); setView({ page: 1, quote: '' }); }
  };
  const show = (id, page, quote) => {
    setActiveId(id); setView({ page, quote });
    if (window.innerWidth < 1280) reader.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const passages = useMemo(() => active ? buildPassages(active.pages) : [], [active?.pages]);
  const scanned = active?.pages.filter(item => item.scanned) || [];
  const invoke = async (prompt, schema, signal) => {
    const result = await base44.integrations.Core.InvokeLLM({ prompt, response_json_schema: schema, enable_project_tools: false, expected_user_id: ownerId, signal });
    signal.throwIfAborted();
    return result;
  };
  const requireText = () => { if (!passages.length) throw Object.assign(new Error('No text'), { code: 'NO_TEXT' }); };

  const ask = event => {
    event.preventDefault();
    const text = question.trim();
    if (!text || !active) return;
    const { id, pages, title } = active;
    void run('ask', async signal => {
      requireText();
      let terms = text;
      const whole = selectPassages(passages, '').length === passages.length;
      if (!whole && needsSearchTerms(text, passages)) {
        const translated = await invoke(termsPrompt(text, passages[0].text), TERMS_SCHEMA, signal);
        terms = `${text} ${(Array.isArray(translated?.terms) ? translated.terms : []).slice(0, 12).join(' ')}`;
      }
      const chosen = selectPassages(passages, terms, PDF_LIMITS.context - text.length);
      if (!chosen.length) { patch(id, item => ({ exchanges: [{ question: text, points: [], none: 'noMatch', read: '' }, ...item.exchanges] })); return; }
      const result = await invoke(answerPrompt({ question: text, title, passages: chosen }), ANSWER_SCHEMA, signal);
      const points = result?.answered === false ? [] : verifyPoints(result?.points, pages);
      patch(id, item => ({ exchanges: [{ question: text, points, none: points.length ? '' : 'noAnswer', read: pageRanges(chosen.map(passage => passage.page)) }, ...item.exchanges] }));
      setQuestion(''); setNoteState('');
    });
  };
  const extract = () => {
    if (!active) return;
    const { id, pages, title } = active;
    void run('extract', async signal => {
      requireText();
      const chosen = extractionPassages(passages);
      const result = await invoke(extractionPrompt({ title, passages: chosen, language: locale }), EXTRACTION_SCHEMA, signal);
      patch(id, { extraction: verifyExtraction(result, pages), extractionRead: pageRanges(chosen.map(passage => passage.page)) });
      setNoteState('');
    });
  };
  const recognise = () => {
    const { id, pdf } = active;
    void run('ocr', async signal => {
      const results = await recognisePages(pdf, scanned.map(item => item.page), { signal, onProgress: (a, b) => setProgress(fill(copy.ocrRunning, { a, b })) });
      const read = new Map(results.filter(item => item.text.length >= 20).map(item => [item.page, item]));
      const average = Math.round([...read.values()].reduce((sum, item) => sum + item.confidence, 0) / (read.size || 1));
      patch(id, item => ({ pages: item.pages.map(page => read.has(page.page) ? { ...page, text: read.get(page.page).text, scanned: false, ocr: true } : page), ocr: fill(copy.ocrDone, { n: read.size, c: average }) }));
    }, copy.errors.OCR);
  };
  const store = () => {
    const { id, blob, name } = active;
    void run('store', async () => {
      const created = await files.upload(new File([blob], name, { type: 'application/pdf' }), { expectedOwnerId: ownerId });
      patch(id, { fileId: created.id, blob: null });
    }, copy.errors.STORE);
  };

  const labels = { ...copy.fields, document: copy.document, notReported: copy.notReported };
  const extracted = documents.filter(item => item.extraction);
  const noteFor = kind => {
    if (kind === 'ask') {
      const entry = active.exchanges[0];
      return normalizeNote({ title: entry.question.slice(0, 180), tags: ['pdf', 'eyra'], content: `${active.title}\n\n${entry.points.map(item => `- ${item.text} [${copy[item.status]}${item.page ? `, ${copy.page.toLowerCase()} ${item.page}` : ''}]${item.quote ? `\n  “${item.quote}”` : ''}`).join('\n')}` });
    }
    return normalizeNote({ title: `${copy.summary}: ${active.title}`.slice(0, 180), tags: ['pdf', 'eyra'], content: extractionMarkdown([active], labels) });
  };
  const saveNote = kind => {
    setNoteState('');
    void run('note', async () => { await base44.entities.Note.create(noteFor(kind), ownerId); setNoteState(kind); }, copy.errors.NOTE);
  };
  const exportWord = list => void run('word', async () => {
    const [{ createManuscriptDocx }, { compileManuscript }] = await Promise.all([import('@/lib/manuscript-docx.mjs'), import('@/lib/paper-citations.mjs')]);
    save(await createManuscriptDocx(compileManuscript(`# ${copy.summary}\n\n${extractionMarkdown(list, labels)}`, [])), 'eylo-pdf-key-points.docx');
  });

  const picker = <div className="flex flex-wrap items-center gap-3">
    <button type="button" disabled={Boolean(busy) || documents.length >= PDF_LIMITS.documents} onClick={() => input.current?.click()} className={documents.length ? button : main}>{busy === 'open' ? <Spinner /> : <FileUp size={16} aria-hidden="true" />}{documents.length ? copy.openMore : copy.open}</button>
    <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" tabIndex={-1} aria-label={copy.open} onChange={event => { choose(event.target.files?.[0]); event.target.value = ''; }} />
    {saved.items.length > 0 && <label className="flex min-w-0 items-center gap-2 text-sm">{copy.fromFiles}
      <select value="" disabled={Boolean(busy) || documents.length >= PDF_LIMITS.documents} onChange={event => { if (event.target.value) void openStored(event.target.value); }} className="min-h-11 min-w-0 max-w-64 rounded-lg border border-border bg-background px-3 text-foreground">
        <option value="">{copy.chooseFile}</option>{saved.items.filter(item => !documents.some(open => open.fileId === item.id)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>}
    {saved.state === 'failed' && <span className="text-sm text-muted-foreground">{copy.filesFailed}</span>}
  </div>;

  return (
    <div lang={locale} className="eylo-page" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!busy) choose(event.dataTransfer.files?.[0]); }}>
      <header className="mb-6">
        <h1 className="eylo-page-heading">{copy.title}</h1>
        <p className="mt-2 max-w-2xl text-base leading-7 text-muted-foreground">{copy.intro}</p>
      </header>
      <div aria-live="polite" role="status" className="min-h-6 text-sm text-muted-foreground">{progress}</div>
      {error && <p role="alert" className="mb-4 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">{error}</p>}

      {!documents.length ? <section className="rounded-2xl border-2 border-dashed border-border px-5 py-16 text-center">
        <FileText size={32} className="mx-auto text-primary" aria-hidden="true" />
        <div className="mt-5 flex justify-center">{picker}</div>
        <p className="mt-2 hidden text-sm text-muted-foreground sm:block">{copy.drop}</p>
        <p className="mx-auto mt-5 max-w-md text-sm leading-6 text-muted-foreground">{copy.local}</p>
      </section> : <>
        <div className="mb-5 flex flex-wrap items-center gap-2" role="group" aria-label={copy.documents}>
          {documents.map(item => <span key={item.id} className={`inline-flex max-w-full items-center rounded-lg border ${item.id === activeId ? 'border-primary bg-primary/10' : 'border-border'}`}>
            <button type="button" aria-pressed={item.id === activeId} onClick={() => { setActiveId(item.id); setView({ page: 1, quote: '' }); setNoteState(''); }} className="min-h-11 min-w-0 truncate px-3 text-left text-sm font-semibold sm:max-w-72">{item.title}</button>
            <button type="button" disabled={Boolean(busy)} onClick={() => close(item)} aria-label={fill(copy.close, { name: item.title })} className="grid h-11 w-11 shrink-0 place-items-center text-muted-foreground hover:text-foreground"><X size={16} aria-hidden="true" /></button>
          </span>)}
          {picker}
        </div>

        {active && <div className="grid items-start gap-6 xl:grid-cols-2">
          <section ref={reader} aria-label={active.title} className="min-w-0 scroll-mt-24 xl:sticky xl:top-24">
            <PdfPage document={active} page={view.page} quote={view.quote} onPage={page => setView({ page, quote: '' })} copy={copy} />
            {active.blob && <button type="button" disabled={Boolean(busy)} onClick={store} title={copy.storeTitle} className={`${button} mt-3`}>{busy === 'store' && <Spinner />}{busy === 'store' ? copy.storing : copy.store}</button>}
            {active.fileId && !requested && <p className="mt-3 text-sm text-muted-foreground">{copy.stored}</p>}
          </section>

          <div className="min-w-0">
            {scanned.length > 0 && <section className="mb-5 rounded-xl border border-amber-500/50 bg-amber-500/10 p-4 text-sm leading-6">
              <p>{fill(copy.scanned, { pages: pageRanges(scanned.map(item => item.page)) })}</p>
              <p className="text-muted-foreground">{copy.ocrLocal}</p>
              <div className="mt-2 flex gap-2"><button type="button" disabled={Boolean(busy)} onClick={recognise} className={button}>{busy === 'ocr' ? <Spinner /> : <ScanText size={16} aria-hidden="true" />}{copy.ocr}</button>
                {busy === 'ocr' && <button type="button" onClick={() => task.current?.abort()} className={button}>{copy.cancel}</button>}</div>
            </section>}
            {active.ocr && <p className="mb-5 rounded-xl border border-border p-3 text-sm leading-6">{active.ocr}</p>}

            <div role="group" aria-label={copy.title} className="mb-5 flex flex-wrap gap-2 border-b border-border pb-3">
              {[['ask', copy.ask], ['summary', copy.summary], ['compare', copy.compare]].map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); setNoteState(''); }} className={`min-h-11 rounded-lg px-4 text-sm font-semibold ${tab === id ? 'bg-primary text-primary-foreground' : 'hover:bg-secondary'}`}>{label}</button>)}
            </div>

            {tab === 'ask' && <>
              <form onSubmit={ask}>
                <label htmlFor="pdf-question" className="text-sm font-semibold">{copy.question}</label>
                <textarea id="pdf-question" rows={2} maxLength={1000} value={question} onChange={event => setQuestion(event.target.value)} placeholder={copy.questionHint} className="mt-2 w-full rounded-lg border border-border bg-background p-3 text-base leading-6 text-foreground" />
                <div className="mt-2 flex flex-wrap items-center gap-2"><button type="submit" disabled={Boolean(busy) || !question.trim()} className={main}>{busy === 'ask' && <Spinner />}{busy === 'ask' ? copy.asking : copy.ask}</button>
                  {busy === 'ask' && <button type="button" onClick={() => task.current?.abort()} className={button}>{copy.cancel}</button>}</div>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">{copy.actions}</p>
              </form>
              {active.exchanges.map((entry, index) => <article key={`${active.exchanges.length - index}`} className="mt-6 border-t border-border pt-5">
                <h2 className="break-words text-lg font-semibold leading-7">{entry.question}</h2>
                <div className="mt-3">{entry.points.length ? <Points points={entry.points} copy={copy} onShow={(page, quote) => show(active.id, page, quote)} /> : <p className="text-sm leading-6 text-muted-foreground">{copy[entry.none]}</p>}</div>
                {entry.read && <p className="mt-4 text-xs leading-5 text-muted-foreground">{fill(copy.read, { pages: entry.read })} {entry.points.length > 0 && copy.answerNote}</p>}
                {index === 0 && entry.points.length > 0 && <button type="button" disabled={Boolean(busy) || noteState === 'ask'} onClick={() => saveNote('ask')} className={`${button} mt-3`}>{noteState === 'ask' ? <Check size={16} aria-hidden="true" /> : busy === 'note' && <Spinner />}{noteState === 'ask' ? copy.savedNote : copy.saveNote}</button>}
              </article>)}
            </>}

            {tab === 'summary' && <>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={Boolean(busy)} onClick={extract} className={active.extraction ? button : main}>{busy === 'extract' && <Spinner />}{busy === 'extract' ? copy.extracting : copy.extract}</button>
                {busy === 'extract' && <button type="button" onClick={() => task.current?.abort()} className={button}>{copy.cancel}</button>}
                {active.extraction && <><button type="button" disabled={Boolean(busy) || noteState === 'summary'} onClick={() => saveNote('summary')} className={button}>{noteState === 'summary' ? copy.savedNote : copy.saveNote}</button><button type="button" disabled={Boolean(busy)} onClick={() => exportWord([active])} className={button}>{copy.word}</button></>}
              </div>
              {active.extraction && <div className="mt-5 space-y-6">
                {EXTRACTION_FIELDS.map(field => <section key={field}><h2 className="mb-2 text-base font-semibold">{copy.fields[field]}</h2>{active.extraction[field].length ? <Points points={active.extraction[field]} copy={copy} onShow={(page, quote) => show(active.id, page, quote)} /> : <p className="text-sm text-muted-foreground">{copy.notReported}</p>}</section>)}
                <p className="text-xs leading-5 text-muted-foreground">{fill(copy.read, { pages: active.extractionRead })} {copy.answerNote}</p>
              </div>}
            </>}

            {tab === 'compare' && (extracted.length < 2 ? <p className="text-sm leading-6 text-muted-foreground">{copy.compareHint}</p> : <>
              <div className="mb-4 flex flex-wrap gap-2"><button type="button" onClick={() => save(comparisonCsv(extracted, labels), 'eylo-pdf-comparison.csv', 'text/csv;charset=utf-8')} className={button}>{copy.csv}</button><button type="button" disabled={Boolean(busy)} onClick={() => exportWord(extracted)} className={button}>{copy.word}</button></div>
              <div tabIndex={0} role="region" aria-label={copy.compare} className="overflow-x-auto rounded-xl border border-border"><table className="w-full border-collapse text-left text-sm" style={{ minWidth: `${8 + extracted.length * 18}rem` }}>
                <thead><tr className="border-b border-border"><th scope="col" className="w-32 p-3"><span className="sr-only">{copy.summary}</span></th>{extracted.map(item => <th key={item.id} scope="col" className="break-words p-3 align-bottom font-semibold">{item.title}</th>)}</tr></thead>
                <tbody>{EXTRACTION_FIELDS.map(field => <tr key={field} className="border-b border-border align-top last:border-0"><th scope="row" className="p-3 font-semibold">{copy.fields[field]}</th>
                  {extracted.map(item => <td key={item.id} className="p-3">{item.extraction[field].length ? <ul className="space-y-3">{item.extraction[field].map((entry, index) => <li key={index} className="leading-6"><span translate="no">{entry.text}</span> <span className={`text-xs font-semibold ${entry.status === 'unconfirmed' ? 'text-destructive' : 'text-muted-foreground'}`}>{copy[entry.status]}</span>{entry.page > 0 && <button type="button" onClick={() => show(item.id, entry.page, entry.quote)} className="block min-h-11 text-sm font-semibold text-primary underline underline-offset-4">{fill(copy.goTo, { n: entry.page })}</button>}</li>)}</ul> : <span className="text-muted-foreground">{copy.notReported}</span>}</td>)}</tr>)}</tbody>
              </table></div>
            </>)}
          </div>
        </div>}
      </>}
    </div>
  );
}

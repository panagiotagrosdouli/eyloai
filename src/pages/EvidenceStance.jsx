import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Loader2, Quote } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useInterfaceLocale } from '@/hooks/useInterfaceLocale';
import { useAuth } from '@/lib/AuthContext';
import { MAX_STANCE_PAPERS, STANCES, STANCE_SCHEMA, readablePapers, stanceCounts, stancePrompt, verifyStances } from '@/lib/evidence-stance.mjs';
import { searchAllPapersWithStatus } from '@/lib/eyra-api';
import { isSafeLiteratureSourceUrl } from '@/lib/literature-review-protocol.mjs';
import { normalizeNote } from '@/lib/notes-domain.mjs';
import { fill } from '@/lib/pdf-copy.mjs';
import { selectPassages, TERMS_SCHEMA, termsPrompt } from '@/lib/pdf-evidence.mjs';
import { saveScholarlyPaper } from '@/lib/research-gap-literature-save.mjs';
import { enoughPaperIndexes } from '@/lib/discovery-source-status.js';
import { STANCE_COPY } from '@/lib/stance-copy.mjs';

const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-secondary disabled:opacity-50';
const BAR = { supports: 'bg-emerald-600', contradicts: 'bg-red-600', mixed: 'bg-amber-500', unclear: 'bg-slate-400' };

export default function EvidenceStance() {
  const { user } = useAuth();
  return user?.id ? <Owned key={user.id} ownerId={user.id} /> : null;
}

function Owned({ ownerId }) {
  const { locale } = useInterfaceLocale();
  const copy = STANCE_COPY[locale] || STANCE_COPY.en;
  const [claim, setClaim] = useState('');
  const [source, setSource] = useState('search');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [saves, setSaves] = useState({});
  const [note, setNote] = useState('');
  const task = useRef(null);
  useEffect(() => () => task.current?.abort(), []);

  const ask = (prompt, schema, signal) => base44.integrations.Core.InvokeLLM({ prompt, response_json_schema: schema, enable_project_tools: false, expected_user_id: ownerId, signal });
  const check = async event => {
    event.preventDefault();
    const statement = claim.trim();
    if (!statement || task.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    task.current = controller;
    setError(''); setResult(null); setSaves({}); setNote(''); setProgress(copy.searching);
    try {
      let query = statement;
      // The indexes and most abstracts are in English.
      if (!/\p{Script=Latin}/u.test(statement)) {
        const translated = await ask(termsPrompt(statement, 'Sleep quality and memory in adults'), TERMS_SCHEMA, signal);
        query = (Array.isArray(translated?.terms) ? translated.terms : []).slice(0, 8).join(' ') || statement;
      }
      let found = [], missing = [];
      if (source === 'library') {
        const page = await base44.entities.SavedPaper.listPage('-created_date', 200, 0, ownerId);
        const readable = page.items.filter(item => String(item.summary || '').length >= 120);
        const ranked = selectPassages(readable.map((item, page_) => ({ page: page_, text: `${item.title} ${item.summary}`.slice(0, 1500) })), query, 1530 * MAX_STANCE_PAPERS);
        found = ranked.map(item => readable[item.page]);
      } else {
        const response = await searchAllPapersWithStatus(query, { limit: 30, recency: 'balanced', signal });
        found = response.papers || [];
        missing = enoughPaperIndexes(response.source_status) ? [] : response.source_status.filter(item => item.status === 'unavailable').map(item => item.label);
      }
      signal.throwIfAborted();
      const papers = readablePapers(found);
      if (!papers.length) { setError(source === 'library' ? copy.noneLibrary : copy.none); return; }
      setProgress(fill(copy.reading, { n: papers.length }));
      const answer = await ask(stancePrompt(statement, papers, locale), STANCE_SCHEMA, signal);
      signal.throwIfAborted();
      setResult({ claim: statement, items: verifyStances(answer, papers), missing });
    } catch { setError(signal.aborted ? copy.stopped : copy.failed); }
    finally { if (task.current === controller) task.current = null; setProgress(''); }
  };
  const save = async (paper, key) => {
    setSaves(current => ({ ...current, [key]: 'saving' }));
    try { await saveScholarlyPaper({ entities: base44.entities, paper, expectedOwnerId: ownerId }); setSaves(current => ({ ...current, [key]: 'saved' })); }
    catch { setSaves(current => ({ ...current, [key]: 'again' })); }
  };
  const counts = result && stanceCounts(result.items);
  const saveNote = async () => {
    setNote('saving');
    try {
      const lines = STANCES.flatMap(stance => { const items = result.items.filter(item => item.stance === stance && !item.retracted); return items.length ? [`## ${copy[stance]}`, ...items.map(item => `- ${item.paper.title} (${item.paper.year || 'n.d.'})${item.quote ? `: “${item.quote}”` : ''}${item.paper.doi ? ` https://doi.org/${item.paper.doi}` : ''}`)] : []; });
      await base44.entities.Note.create(normalizeNote({ title: result.claim.slice(0, 180), tags: ['evidence', 'eyra'], content: `${fill(copy.summary, counts)} ${copy.limits}\n\n${lines.join('\n')}` }), ownerId);
      setNote('saved');
    } catch { setNote(''); setError(copy.failed); }
  };

  return <div lang={locale} className="eylo-page">
    <header className="mb-8"><h1 className="eylo-page-heading">{copy.title}</h1><p className="mt-2 max-w-2xl text-base leading-7 text-muted-foreground">{copy.intro}</p></header>
    <form onSubmit={check} className="max-w-3xl">
      <label className="text-sm font-semibold">{copy.claim}<textarea rows={2} maxLength={500} value={claim} onChange={event => setClaim(event.target.value)} placeholder={copy.example} className="mt-2 block w-full rounded-lg border border-border bg-background p-3 text-lg font-normal leading-7 text-foreground" /></label>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1">{['search', 'library'].map(value => <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"><input type="radio" name="evidence-source" value={value} checked={source === value} onChange={() => setSource(value)} className="h-4 w-4 accent-primary" />{copy[value]}</label>)}</div>
      <div className="mt-2 flex flex-wrap items-center gap-3"><button type="submit" disabled={Boolean(progress) || !claim.trim()} className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-primary px-6 text-base font-semibold text-primary-foreground disabled:opacity-50">{progress && <Loader2 size={16} className="motion-safe:animate-spin" aria-hidden="true" />}{copy.check}</button>
        {progress && <button type="button" onClick={() => task.current?.abort()} className={button}>{copy.cancel}</button>}<span role="status" aria-live="polite" className="text-sm text-muted-foreground">{progress}</span></div>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{copy.uses}</p>
    </form>
    {error && <p role="alert" className="mt-6 max-w-3xl rounded-lg border border-border bg-card p-4 text-sm">{error}</p>}

    {result && <section aria-labelledby="stance-result" className="mt-10">
      <h2 id="stance-result" translate="no" className="max-w-3xl break-words text-2xl font-semibold leading-8">{result.claim}</h2>
      <p className="mt-3 text-lg leading-7">{fill(copy.summary, counts)}</p>
      <div aria-hidden="true" className="mt-4 flex h-4 max-w-3xl gap-0.5 overflow-hidden rounded-full">{STANCES.filter(stance => counts[stance]).map(stance => <span key={stance} className={BAR[stance]} style={{ flexGrow: counts[stance] }} />)}</div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">{STANCES.map(stance => <li key={stance} className="flex items-center gap-2"><span aria-hidden="true" className={`h-3 w-3 rounded-sm ${BAR[stance]}`} />{copy[stance]}: <strong className="tabular-nums">{counts[stance]}</strong></li>)}</ul>
      <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">{copy.limits}{result.missing.length > 0 && ` ${fill(copy.partial, { names: result.missing.join(', ') })}`}</p>
      <button type="button" disabled={Boolean(note)} onClick={saveNote} className={`${button} mt-4`}>{note === 'saved' ? <><Check size={16} aria-hidden="true" />{copy.notesSaved}</> : note === 'saving' ? copy.saving : copy.notes}</button>

      <div className="mt-8 space-y-10">{STANCES.map(stance => { const items = result.items.filter(item => item.stance === stance); return items.length > 0 && <section key={stance} aria-labelledby={`stance-${stance}`}>
        <h3 id={`stance-${stance}`} className="mb-2 flex items-center gap-2 text-lg font-semibold"><span aria-hidden="true" className={`h-3 w-3 rounded-sm ${BAR[stance]}`} />{copy[stance]} ({items.length})</h3>
        <ul className="divide-y divide-border border-y border-border">{items.map(item => { const key = item.paper.id || item.paper.doi || item.paper.title; return <li key={key} className="grid gap-3 py-5 md:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            {isSafeLiteratureSourceUrl(item.paper.url) ? <a translate="no" href={item.paper.url} target="_blank" rel="noopener noreferrer" className="break-words font-semibold leading-6 hover:underline">{item.paper.title}<ArrowUpRight size={14} className="ml-1 inline" aria-hidden="true" /><span className="sr-only"> ({copy.opens})</span></a> : <p className="break-words font-semibold leading-6">{item.paper.title}</p>}
            <p className="mt-1 text-sm text-muted-foreground">{[item.paper.authors, item.paper.year, item.paper.source].filter(Boolean).join('. ')}</p>
            {item.retracted && <p className="mt-2 text-sm font-semibold text-destructive">{copy.retracted}. {copy.retractedNote}</p>}
            {item.quote && <blockquote translate="no" className="mt-2 flex gap-2 break-words rounded-lg bg-secondary/50 px-3 py-2 text-sm leading-6"><Quote size={14} className="mt-1 shrink-0 text-muted-foreground" aria-hidden="true" />{item.quote}</blockquote>}
            {item.reason && <p translate="no" className="mt-2 text-sm leading-6 text-muted-foreground">EYRA: {item.reason}</p>}
            {item.unproven && <p className="mt-2 text-sm leading-6 text-muted-foreground">{copy.unproven}</p>}
          </div>
          {source === 'search' && <button type="button" disabled={['saving', 'saved'].includes(saves[key])} onClick={() => void save(item.paper, key)} className={`${button} self-start justify-self-start`}>{saves[key] === 'saved' && <Check size={16} aria-hidden="true" />}{copy[saves[key]] || copy.save}</button>}
        </li>; })}</ul></section>; })}</div>
    </section>}
  </div>;
}

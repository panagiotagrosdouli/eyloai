import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, GitBranch, Loader2, Plus } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { fetchConnectedPapers } from '@/lib/eyra-api';
import { useInterfaceLocale } from '@/hooks/useInterfaceLocale';
import { CITATION_COPY } from '@/lib/citation-copy.mjs';
import { MAP_LINKS } from '@/lib/citation-map.mjs';
import CitationMap from '@/components/library/CitationMap';
import { saveScholarlyPaper } from '@/lib/research-gap-literature-save.mjs';

const EMPTY = { references: 'emptyReferences', cited_by: 'emptyCited', related: 'emptyRelated' };

/** Follow a saved paper's citations backwards, forwards and sideways. */
export default function ConnectedPapers({ paper }) {
  const { user, status } = useAuth();
  const ownerId = status === 'authenticated' ? user?.id : null;
  if (!ownerId || (!paper?.doi && !paper?.openalex_id)) return null;
  return <Scoped key={`${ownerId}:${paper.id}`} paper={paper} ownerId={ownerId} />;
}

function Scoped({ paper, ownerId }) {
  const { locale } = useInterfaceLocale();
  const copy = CITATION_COPY[locale] || CITATION_COPY.en;
  const numberLocale = locale === 'el' ? 'el' : 'en';
  const [open, setOpen] = useState(false);
  const [view, setView] = useState('list');
  const [link, setLink] = useState('references');
  const [lists, setLists] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState({});
  const request = useRef(null);
  const work = useRef(paper.openalex_id || '');
  useEffect(() => () => request.current?.abort(), []);

  const show = async (kind, page = 1) => {
    setLink(kind);
    setError('');
    request.current?.abort();
    if (page === 1 && lists[kind]) { setLoading(false); return; }
    await load([kind], page);
  };

  /** The map needs all three lists; only the missing ones are requested. */
  const showMap = async () => {
    setView('map');
    setError('');
    request.current?.abort();
    const missing = MAP_LINKS.filter(kind => !lists[kind]);
    if (missing.length) await load(missing, 1); else setLoading(false);
  };

  const load = async (kinds, page) => {
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      for (const kind of kinds) {
        const result = await fetchConnectedPapers({ doi: paper.doi, openalex_id: work.current }, kind, { page, signal: controller.signal });
        if (controller.signal.aborted) return;
        work.current = result.work;
        setLists(current => {
          const before = page === 1 ? [] : current[kind]?.papers || [];
          const known = new Set(before.map(item => item.id));
          return { ...current, [kind]: { ...result, page, papers: [...before, ...result.papers.filter(item => !known.has(item.id))] } };
        });
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure?.status === 429 ? copy.busy : locale === 'el' ? copy.failed : failure?.message || copy.failed);
    } finally {
      if (request.current === controller) { request.current = null; setLoading(false); }
    }
  };

  const save = async item => {
    setSaved(current => ({ ...current, [item.id]: 'saving' }));
    try {
      await saveScholarlyPaper({ entities: base44.entities, paper: { ...item, source_index: 'OpenAlex', journal: item.source === 'OpenAlex' ? '' : item.source }, expectedOwnerId: ownerId });
      setSaved(current => ({ ...current, [item.id]: 'saved' }));
    } catch {
      setSaved(current => ({ ...current, [item.id]: 'failed' }));
    }
  };

  const renderPaper = item => <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
    <div className="min-w-0 flex-1 basis-56">
      <a translate="no" href={item.url} target="_blank" rel="noopener noreferrer" className="break-words text-sm font-semibold hover:underline">{item.title}<ArrowUpRight size={13} className="ml-1 inline" aria-hidden="true" /><span className="sr-only"> {copy.newTab}</span></a>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.authors}{(item.author_ids?.length || 0) > 4 ? ' et al.' : ''}. {item.year || copy.noYear}. {item.source}. {copy.cited(item.cited_by_count.toLocaleString(numberLocale))}.</p>
      {item.is_retracted && <p className="mt-1 text-xs font-semibold text-destructive">{copy.retracted}</p>}
    </div>
    <button type="button" disabled={['saving', 'saved'].includes(saved[item.id])} onClick={() => void save(item)} aria-label={copy.saveLabel(item.title)}
      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-secondary disabled:opacity-60">
      {saved[item.id] === 'saving' ? <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden="true" /> : saved[item.id] === 'saved' ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
      {{ saving: copy.saving, saved: copy.saved, failed: copy.retry }[saved[item.id]] || copy.save}
    </button>
  </li>;

  const list = lists[link];
  return (
    <div className="mt-2">
      <button type="button" aria-expanded={open} onClick={() => { if (!open && !lists[link]) void show(link); setOpen(value => !value); }}
        className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-[11px] font-medium text-foreground hover:bg-muted">
        <GitBranch size={12} aria-hidden="true" />{open ? copy.hide : copy.open}
      </button>
      {open && <section aria-label={copy.region(paper.title)} className="mt-2 rounded-xl border border-border bg-background p-3 sm:p-4">
        <div role="group" aria-label={copy.view} className="mb-3 inline-flex rounded-lg border border-border p-0.5">
          {['list', 'map'].map(kind => <button key={kind} type="button" aria-pressed={view === kind} onClick={() => { if (kind === 'map') void showMap(); else { setView('list'); void show(link); } }}
            className={`min-h-11 rounded-md px-4 text-sm font-semibold ${view === kind ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{copy[kind]}</button>)}
        </div>
        {view === 'list' && <div role="group" aria-label={copy.type} className="flex flex-wrap gap-2">
          {MAP_LINKS.map(id => <button key={id} type="button" aria-pressed={link === id} onClick={() => void show(id)}
            className={`min-h-11 rounded-lg border px-3 text-sm font-semibold ${link === id ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-secondary'}`}>{copy[id]}{Number.isInteger(lists[id]?.total) ? ` (${lists[id].total.toLocaleString(numberLocale)})` : ''}</button>)}
        </div>}
        {error && <p role="alert" className="mt-3 text-sm text-destructive">{error} <button type="button" onClick={() => void (view === 'map' ? showMap() : show(link, (list?.page || 0) + 1))} className="min-h-11 font-semibold underline">{copy.retry}</button></p>}
        {view === 'list' && list && !list.papers.length && !loading && <p className="mt-3 text-sm text-muted-foreground">{copy[EMPTY[link]]}</p>}
        {view === 'map' && !loading && !error && MAP_LINKS.every(kind => lists[kind]) && <CitationMap paper={paper} seedId={`https://openalex.org/${work.current}`} lists={lists} copy={copy} numberLocale={numberLocale} renderPaper={renderPaper} />}
        {view === 'list' && list?.papers.length > 0 && <ul className="mt-3 divide-y divide-border">
          {list.papers.map(renderPaper)}
        </ul>}
        {loading && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={15} className="motion-safe:animate-spin" aria-hidden="true" />{copy.loading}</p>}
        {view === 'list' && list?.hasMore && !loading && !error && <button type="button" onClick={() => void show(link, list.page + 1)} className="mt-2 min-h-11 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-secondary">{copy.more}</button>}
        {view === 'list' && <p className="mt-3 text-xs text-muted-foreground">{copy.note}</p>}
      </section>}
    </div>
  );
}

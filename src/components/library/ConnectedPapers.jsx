import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, GitBranch, Loader2, Plus } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { fetchConnectedPapers } from '@/lib/eyra-api';
import { saveScholarlyPaper } from '@/lib/research-gap-literature-save.mjs';

const LINKS = [
  { id: 'references', label: 'It cites' },
  { id: 'cited_by', label: 'Cited by' },
  { id: 'related', label: 'Related' },
];
const EMPTY = { references: 'OpenAlex lists no references for this paper.', cited_by: 'OpenAlex lists no papers citing this one yet.', related: 'OpenAlex lists no related papers.' };

/** Follow a saved paper's citations backwards, forwards and sideways. */
export default function ConnectedPapers({ paper }) {
  const { user, status } = useAuth();
  const ownerId = status === 'authenticated' ? user?.id : null;
  if (!ownerId || (!paper?.doi && !paper?.openalex_id)) return null;
  return <Scoped key={`${ownerId}:${paper.id}`} paper={paper} ownerId={ownerId} />;
}

function Scoped({ paper, ownerId }) {
  const [open, setOpen] = useState(false);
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
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      const result = await fetchConnectedPapers({ doi: paper.doi, openalex_id: work.current }, kind, { page, signal: controller.signal });
      if (controller.signal.aborted) return;
      work.current = result.work;
      setLists(current => {
        const before = page === 1 ? [] : current[kind]?.papers || [];
        const known = new Set(before.map(item => item.id));
        return { ...current, [kind]: { ...result, page, papers: [...before, ...result.papers.filter(item => !known.has(item.id))] } };
      });
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure?.status === 429 ? 'The citation index is busy. Wait a moment and try again.' : failure?.message || 'Connected papers could not be loaded.');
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

  const list = lists[link];
  return (
    <div className="mt-2">
      <button type="button" aria-expanded={open} onClick={() => { if (!open && !lists[link]) void show(link); setOpen(value => !value); }}
        className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-[11px] font-medium text-foreground hover:bg-muted">
        <GitBranch size={12} aria-hidden="true" />{open ? 'Hide connected papers' : 'Connected papers'}
      </button>
      {open && <section aria-label={`Papers connected to ${paper.title}`} className="mt-2 rounded-xl border border-border bg-background p-3 sm:p-4">
        <div role="group" aria-label="Type of connection" className="flex flex-wrap gap-2">
          {LINKS.map(item => <button key={item.id} type="button" aria-pressed={link === item.id} onClick={() => void show(item.id)}
            className={`min-h-11 rounded-lg border px-3 text-sm font-semibold ${link === item.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-secondary'}`}>{item.label}{Number.isInteger(lists[item.id]?.total) ? ` (${lists[item.id].total.toLocaleString()})` : ''}</button>)}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-destructive">{error} <button type="button" onClick={() => void show(link, (list?.page || 0) + 1)} className="min-h-11 font-semibold underline">Try again</button></p>}
        {list && !list.papers.length && !loading && <p className="mt-3 text-sm text-muted-foreground">{EMPTY[link]}</p>}
        {list?.papers.length > 0 && <ul className="mt-3 divide-y divide-border">
          {list.papers.map(item => <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
            <div className="min-w-0 flex-1 basis-56">
              <a href={item.url} target="_blank" rel="noopener noreferrer" className="break-words text-sm font-semibold hover:underline">{item.title}<ArrowUpRight size={13} className="ml-1 inline" aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span></a>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.authors}{(item.author_ids?.length || 0) > 4 ? ' et al.' : ''}. {item.year || 'Year not recorded'}. {item.source}. Cited {item.cited_by_count.toLocaleString()} times.</p>
              {item.is_retracted && <p className="mt-1 text-xs font-semibold text-destructive">Retracted</p>}
            </div>
            <button type="button" disabled={['saving', 'saved'].includes(saved[item.id])} onClick={() => void save(item)} aria-label={`Save ${item.title}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-secondary disabled:opacity-60">
              {saved[item.id] === 'saving' ? <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden="true" /> : saved[item.id] === 'saved' ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
              {{ saving: 'Saving…', saved: 'Saved', failed: 'Try again' }[saved[item.id]] || 'Save'}
            </button>
          </li>)}
        </ul>}
        {loading && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={15} className="motion-safe:animate-spin" aria-hidden="true" />Looking up citations…</p>}
        {list?.hasMore && !loading && !error && <button type="button" onClick={() => void show(link, list.page + 1)} className="mt-2 min-h-11 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-secondary">Show more</button>}
        <p className="mt-3 text-xs text-muted-foreground">Most cited first, from OpenAlex. Coverage varies by field and year.</p>
      </section>}
    </div>
  );
}

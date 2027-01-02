import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, ArrowRight } from 'lucide-react';
import { confirmDiscoveryLibrarySave } from '@/lib/discovery-library-handoff.mjs';

// Mounted only for an authenticated owner. The parent keys the action by
// account and source, so stale receipts cannot reappear after identity changes.
export default function LibrarySaveAction({ paper, ownerId, onSaved = undefined }) {
  const [state, setState] = useState({ status: 'idle', id: '' });
  const active = useRef(false);
  const pending = useRef(false);
  useLayoutEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const save = async () => {
    if (!active.current || pending.current || !ownerId) return;
    pending.current = true;
    setState({ status: 'saving', id: '' });
    try {
      // Public discovery does not load the private data client for a guest
      // save or perform any private reads simply to display a search result.
      const [{ base44 }, { getUsableSession }, { saveScholarlyPaper, researchPaperIdentity }] = await Promise.all([
        import('@/api/base44Client'),
        import('@/lib/supabaseClient'),
        import('@/lib/research-gap-literature-save.mjs'),
      ]);
      const id = await confirmDiscoveryLibrarySave({
        paper, ownerId, entities: base44.entities, savePaper: saveScholarlyPaper,
        identifyPaper: researchPaperIdentity,
        validateOwner: expectedUserId => getUsableSession({ required: true, validate: true, expectedUserId }),
        isCurrent: () => active.current,
      });
      if (active.current) setState({ status: 'saved', id });
      onSaved?.({ ...paper, id: id || paper.id });
    } catch {
      if (active.current) setState({ status: 'error', id: '' });
    } finally { pending.current = false; }
  };

  return <div className="min-w-0">
    {state.status === 'saved' ? <div>
      <p role="status" className="text-xs font-medium text-foreground">Saved to Library</p>
      <Link to={'/library?focus=' + encodeURIComponent(state.id)} className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-primary underline underline-offset-4">Open saved paper <ArrowRight size={14} aria-hidden="true" /></Link>
    </div> : <>
      <button type="button" onClick={() => void save()} disabled={state.status === 'saving'} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-primary/30 px-3 text-xs font-semibold text-primary hover:bg-primary/5 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <Bookmark size={15} aria-hidden="true" />{state.status === 'saving' ? 'Saving to Library…' : state.status === 'error' ? 'Retry Library save' : 'Save to Library'}
      </button>
      {state.status === 'saving' && <span role="status" className="sr-only">Checking and saving this paper to your Library.</span>}
      {state.status === 'error' && <p role="alert" className="mt-1 max-w-xs text-xs text-muted-foreground">Library save could not be confirmed. Retry or check your Library before continuing.</p>}
    </>}
  </div>;
}

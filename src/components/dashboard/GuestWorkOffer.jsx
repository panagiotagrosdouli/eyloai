import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { getUsableSession } from '@/lib/supabaseClient';
import { clearGuestHandoff, readGuestHandoff, saveGuestHandoff } from '@/lib/guest-handoff.mjs';
import { saveScholarlyPaper } from '@/lib/research-gap-literature-save.mjs';

/** Offers the papers picked before signing in. Nothing is saved until they agree. */
export default function GuestWorkOffer({ ownerId, onSaved }) {
  const [work, setWork] = useState(() => readGuestHandoff(window.localStorage));
  const [state, setState] = useState({ status: 'offer', message: '' });
  const project = useRef(null);
  const busy = useRef(false);

  const save = async () => {
    if (busy.current) return;
    busy.current = true;
    setState({ status: 'saving', message: '' });
    try {
      await getUsableSession({ required: true, validate: true, expectedUserId: ownerId });
      const result = await saveGuestHandoff({
        work, project: project.current,
        createProject: data => base44.entities.Project.create(data, ownerId),
        savePaper: (paper, target) => saveScholarlyPaper({ entities: base44.entities, paper, project: target, expectedOwnerId: ownerId }),
        onProject: created => {
          if (!created?.id || created.user_id !== ownerId) throw new Error('Project could not be verified.');
          project.current = created;
        },
      });
      if (result.failed.length) {
        setWork({ ...work, papers: result.failed });
        setState({ status: 'offer', message: 'Some papers could not be saved. Your project is ready; try the rest again.' });
      } else {
        clearGuestHandoff(window.localStorage);
        setState({ status: 'saved', message: '' });
        onSaved?.();
      }
    } catch {
      setState({ status: 'offer', message: 'This could not be saved. Your papers are still here; try again.' });
    } finally { busy.current = false; }
  };

  if (state.status === 'saved') return <section className="home-offer" role="status">
    <h2>Your papers are in your first project.</h2>
    <Link className="calm-button is-primary" to={`/projects/${encodeURIComponent(project.current.id)}?tab=sources`}>Open project</Link>
  </section>;
  if (!work) return null;
  return <section className="home-offer" aria-labelledby="offer-heading">
    <div>
      <h2 id="offer-heading">Keep the papers you picked</h2>
      <p>You chose these before signing in. Save them in a private project and continue from there.</p>
      <ul translate="no">{work.papers.slice(0, 3).map(paper => <li key={paper.doi || paper.id || paper.url}>{paper.title}</li>)}</ul>
      {work.papers.length > 3 && <p>{`and ${work.papers.length - 3} more`}</p>}
      {state.message && <p role="alert">{state.message}</p>}
    </div>
    <div className="home-offer-actions">
      <button type="button" className="calm-button is-primary" disabled={state.status === 'saving'} onClick={() => void save()}>
        {state.status === 'saving' ? <><Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> Saving…</> : 'Save to a project'}
      </button>
      <button type="button" className="calm-button" disabled={state.status === 'saving'} onClick={() => { clearGuestHandoff(window.localStorage); setWork(null); }}>No, thanks</button>
    </div>
  </section>;
}

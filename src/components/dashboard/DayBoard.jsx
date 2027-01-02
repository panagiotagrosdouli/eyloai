import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { searchOpenAlexWorks } from '@/lib/eyra-api';
import { buildDay, projectSearchTerms, recentSince } from '@/lib/home/day-board.mjs';
import { useAppCopy } from '@/hooks/useAppCopy';
import LibrarySaveAction from '@/components/discovery/LibrarySaveAction';
import { PaperInstitution } from '@/components/discovery/ResearchPhotos';

const whenText = (row, dayName, copy) => (row.when === 'today' ? [copy('Today'), row.time] : [`${row.when === 'late' ? `${copy('Late since')} ` : ''}${dayName.format(new Date(`${row.day}T12:00:00`))}`, row.time]).filter(Boolean).join(', ');

/** Published in the last weeks and matching the current project's own question. */
export function NewPapers({ project, ownerId }) {
  const { copy } = useAppCopy();
  const terms = projectSearchTerms(project);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ status: 'loading', papers: [] });
  useEffect(() => {
    if (!terms) return undefined;
    const controller = new AbortController();
    setState({ status: 'loading', papers: [] });
    searchOpenAlexWorks(terms, 8, 'relevance', { since: recentSince(), throwOnError: true, signal: controller.signal })
      .then(papers => { if (!controller.signal.aborted) setState({ status: 'ready', papers: papers.filter(paper => !paper.is_retracted).slice(0, 3) }); })
      .catch(() => { if (!controller.signal.aborted) setState({ status: 'error', papers: [] }); });
    return () => controller.abort();
  }, [terms, attempt]);

  return (
    <section className="day-new" aria-labelledby="day-new-heading">
      <h2 id="day-new-heading">{copy('New for your question')}</h2>
      {!terms ? (
        <p className="calm-state">{copy('Write the question of')} <Link to={`/projects/${encodeURIComponent(project.id)}?tab=overview`} className="calm-link">{project.title || copy('your project')}</Link> {copy('and new papers about it will appear here.')}</p>
      ) : (
        <>
          <p className="calm-kind">{copy('Published in the last 45 days, searched for')} “{terms}”</p>
          {state.status === 'loading' && <p className="calm-state" role="status"><Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> {copy('Looking for new papers…')}</p>}
          {state.status === 'error' && <p className="calm-state" role="status">{copy('The paper index did not answer.')} <button type="button" className="calm-link" onClick={() => setAttempt(value => value + 1)}>{copy('Try again')}</button></p>}
          {state.status === 'ready' && !state.papers.length && <p className="calm-state">{copy('Nothing new matched.')} <Link className="calm-link" to={`/search?q=${encodeURIComponent(terms)}`}>{copy('Search all years')}</Link></p>}
          {state.papers.length > 0 && (
            <ul>
              {state.papers.map(paper => (
                <li key={paper.id}>
                  <a className="calm-title" href={paper.url} target="_blank" rel="noopener noreferrer">{paper.title}</a>
                  <p className="calm-kind">{paper.authors || copy('Authors not reported')}</p>
                  <PaperInstitution institution={paper.lead_institution} />
                  <LibrarySaveAction paper={paper} ownerId={ownerId} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/** What is late, due today or coming this week. */
export default function DayBoard({ ownerId, tasks, tasksAvailable }) {
  const { copy, language } = useAppCopy();
  const dayName = new Intl.DateTimeFormat(language, { weekday: 'long', day: 'numeric', month: 'short' });
  const [meetings, setMeetings] = useState({ rows: [], failed: false });
  useEffect(() => {
    let active = true;
    base44.entities.Meeting.list('-date', 50, ownerId)
      .then(rows => { if (active) setMeetings({ rows, failed: false }); })
      .catch(() => { if (active) setMeetings({ rows: [], failed: true }); });
    return () => { active = false; };
  }, [ownerId]);
  const rows = buildDay({ tasks: tasksAvailable ? tasks : [], meetings: meetings.rows });
  const missing = [!tasksAvailable && 'Tasks', meetings.failed && 'Meetings'].filter(Boolean);

  return (
    <section className="day-board" aria-labelledby="day-heading">
      <h2 id="day-heading">{dayName.format(new Date())}</h2>
      {missing.length > 0 && <p className="calm-state" role="status">{missing.map(copy).join(` ${copy('and')} `)} {copy('could not be loaded.')}</p>}
      {rows.length > 0 ? (
        <ul className="day-list">
          {rows.slice(0, 6).map(row => (
            <li key={row.key} data-when={row.when}>
              <Link to={row.to}><span className="calm-title">{row.title}</span>
                <span className="calm-kind">{whenText(row, dayName, copy)}, {copy(row.kind.toLowerCase())}</span></Link>
            </li>
          ))}
        </ul>
      ) : missing.length === 0 && <p className="calm-state">{copy('Nothing is due this week. A clear day to read.')}</p>}
      <p className="day-add"><Link className="calm-link" to="/life">{copy('Add a task')}</Link> <Link className="calm-link" to="/meetings">{copy('Plan a meeting')}</Link></p>
    </section>
  );
}

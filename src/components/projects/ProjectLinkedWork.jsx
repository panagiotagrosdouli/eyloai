import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useWorkspaceSyncRefresh } from '@/lib/use-workspace-sync-refresh';

const KINDS = [
  { id: 'notes', title: 'Notes', entity: 'Note', table: 'notes', empty: 'No notes about this project yet.', untitled: 'Untitled note', to: '/notes?focus=', add: '/notes?new=1&project_id=', action: 'Write a note', detail: note => (Array.isArray(note.tags) ? note.tags.slice(0, 3).join(', ') : '') },
  { id: 'tasks', title: 'Tasks', entity: 'LifeTask', table: 'life_tasks', empty: 'No personal tasks linked to this project.', untitled: 'Untitled task', to: '/life?focus=', add: '/life', action: 'Add a task', detail: task => [task.status === 'done' ? 'Done' : '', task.due_date ? `due ${task.due_date}` : ''].filter(Boolean).join(', ') },
];

/** Notes and tasks written elsewhere and linked to this project, so a link is never a dead end. */
export default function ProjectLinkedWork({ projectId, ownerId }) {
  const [state, setState] = useState({ notes: null, tasks: null });
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt(value => value + 1);
  useWorkspaceSyncRefresh(ownerId, KINDS.map(kind => kind.table), retry);
  useEffect(() => {
    let active = true;
    for (const kind of KINDS) {
      base44.entities[kind.entity].filter({ project_id: projectId }, '-updated_date', 20, ownerId)
        .then(rows => { if (active) setState(current => ({ ...current, [kind.id]: rows })); })
        .catch(() => { if (active) setState(current => ({ ...current, [kind.id]: 'error' })); });
    }
    return () => { active = false; };
  }, [projectId, ownerId, attempt]);

  return (
    <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
      {KINDS.map(kind => {
        const rows = state[kind.id];
        return (
          <section key={kind.id} className="min-w-0" aria-labelledby={`linked-${kind.id}`}>
            <div className="flex items-baseline justify-between gap-3 border-b-2 border-foreground pb-2">
              <h3 id={`linked-${kind.id}`} className="text-lg font-semibold">{kind.title}</h3>
              <Link to={kind.id === 'notes' ? kind.add + encodeURIComponent(projectId) : kind.add} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4">{kind.action}</Link>
            </div>
            {rows === null && <p role="status" className="py-3 text-sm text-muted-foreground">Loading…</p>}
            {rows === 'error' && <p role="alert" className="py-3 text-sm text-destructive">{kind.title} could not be loaded. <button type="button" onClick={retry} className="min-h-11 underline">Try again</button></p>}
            {Array.isArray(rows) && !rows.length && <p className="py-3 text-sm text-muted-foreground">{kind.empty}</p>}
            {Array.isArray(rows) && rows.length > 0 && (
              <ul>
                {rows.map(row => (
                  <li key={row.id} className="border-b border-border">
                    <Link to={kind.to + encodeURIComponent(row.id)} className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 py-2 hover:underline">
                      <span className="min-w-0 [overflow-wrap:anywhere] font-medium">{row.title || kind.untitled}</span>
                      <span className="text-sm text-muted-foreground">{kind.detail(row)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

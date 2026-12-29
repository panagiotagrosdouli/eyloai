import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { THREAD_STAGES, threadStageForPath } from '@/lib/home/evidence-thread.mjs';

/** A quiet "you are here" rail on the pages that belong to a research stage. */
export default function EvidenceThreadBar() {
  const { pathname } = useLocation();
  const current = threadStageForPath(pathname);
  if (!current) return null;
  return (
    <nav aria-label="Research thread" className="thread-bar">
      <ol>
        {THREAD_STAGES.map(stage => (
          <li key={stage.id}>
            <Link to={stage.to} aria-current={stage.id === current ? 'step' : undefined}>{stage.label}</Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

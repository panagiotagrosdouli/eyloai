import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardCheck, Compass, FolderKanban, CalendarDays, Search } from 'lucide-react';
import { RESEARCH_STEPS } from '../../lib/research-steps.mjs';

const icons = { Discover: Search, Understand: Compass, Organize: FolderKanban, Decide: ClipboardCheck, Plan: CalendarDays };

export default function EvidenceJourneyNav({ current = '', className = '', privateWorkspace = false }) {
  return (
    <nav aria-label="Research journey" className={className}>
      <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {RESEARCH_STEPS.map(([label, detail, path], index) => {
          const Icon = icons[label];
          const active = current === label;
          return (
            <li key={label} className="min-w-0">
              <Link
                to={path}
                aria-current={active ? 'step' : undefined}
                className={`group flex h-full min-h-14 scroll-my-24 items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:flex-col lg:items-start lg:py-3 ${active ? 'border-primary/50 bg-primary/5' : 'border-border bg-card hover:border-primary/30 hover:bg-secondary/40'}`}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="block text-sm font-semibold text-foreground">{index + 1}. {label}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{detail}</span>
                </span>
                <ArrowRight size={14} className="ml-auto shrink-0 text-muted-foreground group-hover:text-primary lg:hidden" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ol>
      {!privateWorkspace && <p className="mt-2 text-xs leading-5 text-muted-foreground">Search is public. Sign in to open your library, projects, decisions and calendar.</p>}
    </nav>
  );
}

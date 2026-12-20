import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardCheck, Compass, FolderKanban, ListChecks, Search } from 'lucide-react';

const STEPS = [
  { label: 'Find evidence', detail: 'Search sources', to: '/discover', icon: Search },
  { label: 'Understand', detail: 'Compare findings', to: '/projects', icon: Compass },
  { label: 'Organize', detail: 'Build a project', to: '/projects', icon: FolderKanban },
  { label: 'Decide', detail: 'Record a decision', to: '/projects', icon: ClipboardCheck },
  { label: 'Plan', detail: 'Choose next actions', to: '/life', icon: ListChecks },
];

export default function EvidenceJourneyNav({ current = '', className = '', privateWorkspace = false }) {
  const routes = privateWorkspace
    ? ['/workspace/literature-search', '/library', '/projects', '/projects', '/life']
    : ['/discover', '/discover', '/projects', '/projects', '/life'];
  const steps = STEPS.map((step, index) => ({ ...step, to: routes[index] }));
  return (
    <nav aria-label="Research journey" className={className}>
      <ol className="grid gap-2 sm:grid-cols-5">
        {steps.map((step, index) => {
          const Icon = step.icon;
          const active = current === step.label;
          return (
            <li key={step.label} className="min-w-0">
              <Link
                to={step.to}
                aria-current={active ? 'step' : undefined}
                className={`group flex min-h-[5.25rem] items-start gap-3 rounded-xl border px-3 py-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${active ? 'border-primary/50 bg-primary/5' : 'border-border bg-card hover:border-primary/30 hover:bg-secondary/40'}`}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-foreground">{index + 1}. {step.label}</span>
                  <span className="mt-1 block text-[11px] leading-4 text-muted-foreground">{step.detail}</span>
                </span>
                <ArrowRight size={14} className="ml-auto hidden shrink-0 text-muted-foreground group-hover:text-primary lg:block" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

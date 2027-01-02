import React from 'react';
import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { Link } from 'react-router-dom';

/** Shared product header for every authenticated EYLO tool surface. */
export default function ToolPageHeader({
  title,
  description,
  category = 'Workspace',
  backHref = '/tools',
  backLabel = 'All tools',
  eyebrow = 'EYLO tool',
  status = 'Private workspace',
  actions = null,
}) {
  return (
    <header className="premium-product-header overflow-hidden rounded-[1.25rem] border border-border/80 bg-card shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-5 p-5 sm:p-7">
        <div className="min-w-0 flex-1 basis-full sm:basis-0">
          <Link to={backHref} className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <ArrowLeft size={14} aria-hidden="true" className="shrink-0" /> <span className="min-w-0 [overflow-wrap:anywhere]">{backLabel}</span>
          </Link>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">{eyebrow}</span>
            <span className="rounded-full border border-border bg-secondary/60 px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">{category}</span>
          </div>
          <h1 className="eylo-page-heading mt-2 break-words">{title}</h1>
          {description && <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-muted-foreground">
            <LockKeyhole size={13} aria-hidden="true" /> {status}
          </span>
          {actions}
        </div>
      </div>
    </header>
  );
}

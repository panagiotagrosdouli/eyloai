import React from 'react';
import { ArrowRight, Loader2, Settings2 } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function AccessState({
  loading = false,
  loadingLabel = 'Checking access',
  icon: Icon = Settings2,
  eyebrow = 'Service status',
  title = '',
  description = '',
  actionLabel = 'Return to workspace',
  actionHref = '/home',
  onRetry = undefined,
  note = undefined,
}) {
  if (loading) {
    return (
      <main className="grid min-h-[55vh] place-items-center px-5" role="status">
        <div className="text-center">
          <Loader2 className="mx-auto animate-spin text-primary" size={24} aria-hidden="true" />
          <p className="mt-3 text-sm text-muted-foreground">{loadingLabel}</p>
        </div>
      </main>
    );
  }
  return (
    <main className="mx-auto grid min-h-[70vh] max-w-3xl place-items-center px-5 py-16 text-center">
      <section className="w-full rounded-[1.25rem] border border-border/80 bg-card p-7 shadow-sm sm:p-10">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-primary/15 bg-primary/10 text-primary">
          <Icon size={22} aria-hidden="true" />
        </div>
        <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">{eyebrow}</p>
        <h1 className="mx-auto mt-3 max-w-2xl font-heading text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-muted-foreground">{description}</p>
        {note && <p className="mx-auto mt-4 max-w-xl rounded-xl border border-border bg-background px-4 py-3 text-left text-xs leading-5 text-muted-foreground">{note}</p>}
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link to={actionHref} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-foreground px-5 py-3 text-sm font-semibold text-background transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            {actionLabel} <ArrowRight size={13} aria-hidden="true" />
          </Link>
          {onRetry && <button type="button" onClick={onRetry} className="min-h-11 rounded-xl border border-border bg-card px-5 py-3 text-sm font-semibold text-foreground hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Check again</button>}
        </div>
      </section>
    </main>
  );
}

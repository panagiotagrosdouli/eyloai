import { reviewScreeningFlow } from '@/lib/literature-review-flow.mjs';

export default function ReviewScreeningFlow({ protocol, authorizedPaperIds }) {
  const flow = reviewScreeningFlow(protocol, authorizedPaperIds);
  return <section className="mb-6 rounded-xl border border-border bg-card p-5" aria-labelledby="review-screening-flow">
    <h2 id="review-screening-flow" className="text-base font-semibold">Recorded screening flow</h2>
    <p className="mt-1 text-xs text-muted-foreground">A descriptive flow of your current screening log, including unsaved edits. Not a completed PRISMA diagram.</p>
    {!flow.available ? <p role="status" className="mt-3 text-sm text-muted-foreground">{flow.reason} Screening flow unavailable.</p> : <>
      <div className="mt-4 mx-auto max-w-xl space-y-3">
        <div className="rounded-lg border border-border p-3 text-center text-sm">Recorded publications <strong className="block text-lg tabular-nums">{flow.counts.recorded}</strong></div>
        <div aria-hidden="true" className="text-center text-muted-foreground">↓</div>
        <div className="grid gap-2 sm:grid-cols-3">
          {[[ 'Title/abstract included', flow.counts.titleIncluded ], ['Title/abstract excluded', flow.counts.titleExcluded], ['Title/abstract undecided', flow.counts.titlePending]].map(([label,count])=><div key={label} className="rounded-lg border border-border p-3 text-center text-xs">{label}<strong className="mt-1 block text-base tabular-nums">{count}</strong></div>)}
        </div>
        <p className="text-center text-xs text-muted-foreground">↓ From title/abstract included records only</p>
        <div className="grid grid-cols-2 gap-2">
          {[[ 'Full-text included', flow.counts.fullTextIncluded ], ['Full-text excluded',flow.counts.fullTextExcluded], ['Full text not retrieved',flow.counts.notRetrieved], ['Full text not assessed',flow.counts.fullTextPending]].map(([label,count])=><div key={label} className="rounded-lg border border-border p-3 text-center text-xs">{label}<strong className="mt-1 block text-base tabular-nums">{count}</strong></div>)}
        </div>
      </div>
      {flow.fullTextExclusionReasons.length > 0 && <div className="mt-4"><h3 className="text-sm font-semibold">Recorded full-text exclusion reasons</h3><dl className="mt-2 space-y-1 text-sm">{flow.fullTextExclusionReasons.map(item=><div key={item.reason} className="flex justify-between gap-3"><dt className="break-all">{item.reason}</dt><dd className="tabular-nums">{item.count}</dd></div>)}</dl></div>}
      <p className="mt-3 text-xs text-muted-foreground">{flow.limitation}</p>
    </>}
  </section>;
}

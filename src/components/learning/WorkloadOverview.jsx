import { useMemo } from 'react';
import { summarizeTaskWorkload, summarizeFlashcardWorkload } from '@/lib/workload-overview.mjs';

export default function WorkloadOverview({records,today,kind,unavailable=false}) {
  const summary=useMemo(()=>{
    if(unavailable)return null;
    try{return kind==='flashcards'?summarizeFlashcardWorkload(records,today):summarizeTaskWorkload(records,today);}
    catch{return null;}
  },[records,today,kind,unavailable]);
  if(unavailable)return null;
  if(!summary)return <p role="status" className="mb-5 text-xs text-muted-foreground">Workload overview unavailable: reload and check saved records.</p>;
  const labels=kind==='flashcards'?[
    ['Unscheduled',summary.unscheduled],['Overdue',summary.overdue],['Today',summary.today],['Next 7 days',summary.nextSeven],['Later',summary.later],
  ]:[
    ['Overdue',summary.overdue],['Today',summary.today],['Next 7 days',summary.nextSeven],['Later',summary.later],['No date',summary.undated],
  ];
  return <section className="mb-5 space-y-3 rounded-xl border border-border bg-card p-4" aria-label="Loaded workload forecast">
    <h2 className="text-sm font-semibold">{kind==='flashcards'?'Scheduled review workload':'Deadline workload'}</h2>
    <p className="text-xs text-muted-foreground">Based on {records.length} loaded {kind==='flashcards'?'decks':'items'}, local calendar date {today}. Additional saved records may exist. Next 7 days excludes today. {kind==='flashcards'?'Review dates can change after grading; this is not a prediction of learning outcomes.':'Completed items are excluded.'}</p>
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">{labels.map(([label,value])=><div key={label} className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd></div>)}</dl>
    {kind==='study'&&<p className="text-sm">Dated open exams from today onward: {summary.upcomingExams}.</p>}
    {summary.invalid>0&&<p role="status" className="text-xs text-muted-foreground">{summary.invalid} invalid date records excluded from date groups; check the saved data.</p>}
  </section>;
}

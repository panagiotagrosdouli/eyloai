import { useMemo } from 'react';
import { summarizeQuizAttemptHistory } from '@/lib/quiz-attempt-history.mjs';

export default function QuizAttemptHistory({attempts,quizId}) {
  const history=useMemo(()=>{
    try{return summarizeQuizAttemptHistory(attempts,quizId);}catch{return null;}
  },[attempts,quizId]);
  if(!history)return <p role="status" className="text-sm text-muted-foreground">Saved attempt history could not be verified. Reload the quiz before comparing results.</p>;
  if(!history.count)return null;
  return <section className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5" aria-label="Saved quiz attempt history">
    <h3 className="text-lg font-semibold">Saved attempt history</h3>
    <p className="text-xs text-muted-foreground">{history.count} loaded attempts, most recent first. Older attempts may exist. Scores reflect saved quiz grading. Matching question identifiers do not verify unchanged wording, grading rules, exam difficulty or mastery.</p>
    {history.comparable?<p className="text-sm">Best loaded score: {history.best}%.</p>:<p className="text-sm text-muted-foreground">Saved question sets differ; no best-score comparison is shown.</p>}
    <ul className="divide-y divide-border">{history.attempts.map(row=><li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><time dateTime={row.completedAt}>{new Date(row.completedAt).toLocaleString()}</time><span className="font-medium tabular-nums">{row.correct}/{row.total} ({row.percent}%)</span></li>)}</ul>
  </section>;
}

import { useEffect, useMemo, useState } from 'react';
import { summarizeGoalMilestones } from '@/lib/goal-milestone-overview.mjs';

function localDay() {
  const date = new Date();
  return [String(date.getFullYear()).padStart(4,'0'), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}

export default function GoalMilestoneOverview({goals,owner,unavailable=false}) {
  const [day,setDay] = useState(localDay);
  useEffect(()=>{
    const refresh=()=>setDay(localDay());
    const timer=window.setInterval(refresh,30000);
    document.addEventListener('visibilitychange',refresh);
    return()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};
  },[]);
  const summary=useMemo(()=>{
    if(unavailable||!owner)return null;
    try{return summarizeGoalMilestones(goals,owner,day);}catch{return null;}
  },[goals,owner,day,unavailable]);
  if(unavailable||!owner)return null;
  if(!summary)return <p role="status" className="my-3 text-xs text-muted-foreground">Goal overview unavailable. Reload or review saved goal records.</p>;
  const metrics=[
    ['Active goals',summary.active],['Overdue targets',summary.overdueTargets],
    ['Overdue milestones',summary.overdueMilestones],['Due today or next 7 days',summary.upcomingMilestones],
  ];
  return <section className="my-3 space-y-3 rounded-xl border border-border bg-card p-4" aria-label="Saved goal milestone overview">
    <h3 className="text-sm font-semibold">Goal progress and next deadlines</h3>
    <p className="text-xs text-muted-foreground">Based on {goals.length} loaded saved goals as of {day} (local date). Additional saved records may exist. Only active goals contribute to deadline and milestone counts.</p>
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">{metrics.map(([label,value])=><div key={label} className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd></div>)}</dl>
    <p className="text-xs">{summary.activeMilestonesDone} completed and {summary.activeMilestonesOpen} open milestones in active goals; {summary.undatedMilestones} open without a date; {summary.activeWithoutMilestones} active goals without milestones.</p>
    <p className="text-xs text-muted-foreground">{summary.paused} paused · {summary.completed} marked completed. Goal status and milestone completion are user records, not independent outcome verification.</p>
    {summary.invalidDates>0&&<p role="status" className="text-xs text-muted-foreground">{summary.invalidDates} invalid dates excluded from deadline counts.</p>}
  </section>;
}

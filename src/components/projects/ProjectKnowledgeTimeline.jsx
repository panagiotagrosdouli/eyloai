import { useState } from "react";
import { Link } from "react-router-dom";
import { buildProjectKnowledgeTimeline } from "@/lib/project-knowledge-timeline.mjs";

export default function ProjectKnowledgeTimeline({ project }) {
  const timeline = buildProjectKnowledgeTimeline(project);
  const [sourceFilter,setSourceFilter] = useState("all");
  const sources = [...new Set([...timeline.entries,...timeline.scheduled].map(entry=>entry.source))].sort();
  const entries = timeline.entries.filter(entry=>sourceFilter==="all"||entry.source===sourceFilter);
  const scheduled = timeline.scheduled.filter(entry=>sourceFilter==="all"||entry.source===sourceFilter);
  const dateLabels = {recorded_date:"Researcher-entered record date",last_updated:"Last edited (recorded date)",created_date:"Created (recorded date)",due_date:"Recorded deadline",review_date:"Planned review date"};
  const renderEntry = entry => <li key={entry.id} className="flex flex-wrap items-start justify-between gap-2 py-3"><div className="min-w-0"><time className="text-xs text-muted-foreground" dateTime={entry.date}>{entry.date}</time><span className="ml-2 text-xs text-muted-foreground">{dateLabels[entry.date_kind]}</span><p className="break-words text-sm font-medium">{entry.title}</p><p className="text-xs text-muted-foreground">{entry.source} · {entry.status.replaceAll("_"," ")}</p></div><Link className="inline-flex min-h-11 items-center text-xs font-semibold text-primary underline underline-offset-4" to={entry.href}>Open source</Link></li>;
  return <section aria-labelledby="project-knowledge-timeline-title" className="rounded-xl border border-border bg-card p-4 sm:p-5">
    <h2 id="project-knowledge-timeline-title" className="text-base font-semibold">Knowledge timeline</h2>
    <p className="mt-1 text-xs leading-5 text-muted-foreground">Dated entries and decisions from this saved project, linked to their source workspaces. Dates and statuses are researcher-entered. This view is read-only and is not an audit log.</p>
    {timeline.unavailable.length > 0 && <p role="status" className="mt-3 rounded-lg border border-border p-3 text-xs">Some saved records could not be read: {timeline.unavailable.join(", ")}. Open those workspaces to review their saved data.</p>}
    <label className="mt-4 block text-xs font-medium">Filter source workspace<select value={sourceFilter} onChange={event=>setSourceFilter(event.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm sm:max-w-xs"><option value="all">All sources</option>{sources.map(source=><option key={source} value={source}>{source}</option>)}</select></label>
    <h3 className="mt-4 text-sm font-semibold">Recorded history ({entries.length})</h3>
    {entries.length ? <ol className="divide-y divide-border">{entries.map(renderEntry)}</ol> : <p className="mt-2 text-sm text-muted-foreground">No readable dated entries match this view.</p>}
    <h3 className="mt-5 text-sm font-semibold">Scheduled dates ({scheduled.length})</h3>
    <p className="text-xs text-muted-foreground">Deadlines and review dates are recorded plans, not proof of completion. Past dates and completed records may still appear here.</p>
    {scheduled.length ? <ol className="divide-y divide-border">{scheduled.map(renderEntry)}</ol> : <p className="mt-2 text-sm text-muted-foreground">No recorded deadlines or review dates match this view.</p>}
    {timeline.project_version && <p className="mt-3 text-xs text-muted-foreground">Project snapshot · {timeline.project_version}. Reload after saving records in another workspace.</p>}
  </section>;
}

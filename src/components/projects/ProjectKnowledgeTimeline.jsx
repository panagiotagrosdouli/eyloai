import { Link } from "react-router-dom";
import { buildProjectKnowledgeTimeline } from "@/lib/project-knowledge-timeline.mjs";

export default function ProjectKnowledgeTimeline({ project }) {
  const timeline = buildProjectKnowledgeTimeline(project);
  return <section aria-labelledby="project-knowledge-timeline-title" className="rounded-xl border border-border bg-card p-4 sm:p-5">
    <h2 id="project-knowledge-timeline-title" className="text-base font-semibold">Knowledge timeline</h2>
    <p className="mt-1 text-xs leading-5 text-muted-foreground">Dated entries and decisions from this saved project, linked to their source workspaces. Dates and statuses are researcher-entered. This view is read-only and is not an audit log.</p>
    {timeline.unavailable.length > 0 && <p role="status" className="mt-3 rounded-lg border border-border p-3 text-xs">Some saved records could not be read: {timeline.unavailable.join(", ")}. Open those workspaces to review their saved data.</p>}
    {timeline.entries.length ? <ol className="mt-4 divide-y divide-border">{timeline.entries.map((entry) => <li key={entry.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
      <div className="min-w-0"><time className="text-xs text-muted-foreground" dateTime={entry.date}>{entry.date}</time><p className="break-words text-sm font-medium">{entry.title}</p><p className="text-xs text-muted-foreground">{entry.source} · {entry.status.replaceAll("_", " ")}</p></div>
      <Link className="inline-flex min-h-10 items-center text-xs font-semibold text-primary underline underline-offset-4" to={entry.href}>Open source</Link>
    </li>)}</ol> : <p className="mt-4 text-sm text-muted-foreground">No dated research entries or decisions are saved in this project yet.</p>}
    {timeline.project_version && <p className="mt-3 text-xs text-muted-foreground">Project snapshot · {timeline.project_version}. Reload after saving records in another workspace.</p>}
  </section>;
}

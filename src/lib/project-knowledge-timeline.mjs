import { readResearchRecords } from "./research-records.mjs";
import { validateDecision } from "./decision-workspace.mjs";

const WORKSPACES = [
  { kind: "journal", label: "Research Journal", href: "journal" },
  { kind: "experiments", label: "Experiment Lab", href: "experiments" },
  { kind: "publications", label: "Publication Tracker", href: "publications" },
];

function dateOnly(value) {
  if (typeof value !== "string") return "";
  const match = /^(\d{4}-\d{2}-\d{2})(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.exec(value);
  if (!match) return "";
  const parsed = new Date(`${match[1]}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== match[1]) return "";
  if (!Number.isFinite(Date.parse(value))) return "";
  return match[1];
}

/** Build a read-only timeline from the currently loaded, owner-authorized project snapshot. */
export function buildProjectKnowledgeTimeline(project) {
  if (!project?.id) throw new Error("A saved project is required.");
  const projectPath = `/projects/${encodeURIComponent(project.id)}`;
  const entries = [];
  const scheduled = [];
  const unavailable = [];
  for (const workspace of WORKSPACES) {
    try {
      for (const row of readResearchRecords(workspace.kind, project)) {
        entries.push({
          id: `${workspace.kind}:${row.id}`,
          source: workspace.label,
          href: `${projectPath}/research/${workspace.href}`,
          date: row.date,
          title: row.title,
          status: row.status,
          date_kind: "recorded_date",
        });
        if (row.due_date) scheduled.push({id:`${workspace.kind}:${row.id}:due`,source:workspace.label,href:`${projectPath}/research/${workspace.href}`,date:row.due_date,title:row.title,status:row.status,date_kind:"due_date"});
      }
    } catch {
      unavailable.push(workspace.label);
    }
  }
  try {
    const decisions = project.decision_records ?? [];
    if (!Array.isArray(decisions) || decisions.length > 100) throw new Error("Unsupported decision history.");
    const decisionEntries = [];
    const decisionScheduled = [];
    const ids = new Set();
    for (const decision of decisions) {
      if (!decision || !validateDecision(decision).valid || typeof decision.id !== "string" || !decision.id.trim() || decision.id !== decision.id.trim() || decision.id.length > 80 || ids.has(decision.id)) throw new Error("Unsupported or duplicate decision.");
      ids.add(decision.id);
      const updated = dateOnly(decision.updated_date);
      const created = dateOnly(decision.created_date);
      const date = updated || created;
      const base = {source:"Decision Workspace",href:`${projectPath}/decisions`,title:decision.title,status:decision.status};
      // A review deadline is not evidence that a decision was made or edited.
      if (date) decisionEntries.push({...base,id:`decision:${decision.id}`,date,date_kind:updated?"last_updated":"created_date"});
      else if (!dateOnly(decision.review_date)) throw new Error("Decision has no valid recorded date.");
      if (decision.review_date) decisionScheduled.push({...base,id:`decision:${decision.id}:review`,date:decision.review_date,date_kind:"review_date"});
    }
    entries.push(...decisionEntries);
    scheduled.push(...decisionScheduled);
  } catch {
    unavailable.push("Decision Workspace");
  }
  const tie = (a,b) => a.source.localeCompare(b.source) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
  entries.sort((a, b) => b.date.localeCompare(a.date) || tie(a,b));
  scheduled.sort((a,b) => a.date.localeCompare(b.date) || tie(a,b));
  return { project_id: String(project.id), project_version: project.updated_date || null, entries, scheduled, unavailable };
}

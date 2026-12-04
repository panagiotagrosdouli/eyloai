import { readResearchRecords } from "./research-records.mjs";
import { normalizeDecisionList, validateDecision } from "./decision-workspace.mjs";

const WORKSPACES = [
  { kind: "journal", label: "Research Journal", href: "journal" },
  { kind: "experiments", label: "Experiment Lab", href: "experiments" },
  { kind: "publications", label: "Publication Tracker", href: "publications" },
];

function dateOnly(value) {
  if (typeof value !== "string") return "";
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  if (!match) return "";
  const parsed = new Date(`${match[1]}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== match[1]) return "";
  return match[1];
}

/** Build a read-only timeline from the currently loaded, owner-authorized project snapshot. */
export function buildProjectKnowledgeTimeline(project) {
  if (!project?.id) throw new Error("A saved project is required.");
  const projectPath = `/projects/${encodeURIComponent(project.id)}`;
  const entries = [];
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
        });
      }
    } catch {
      unavailable.push(workspace.label);
    }
  }
  try {
    const decisions = project.decision_records ?? [];
    if (!Array.isArray(decisions) || decisions.length > 100) throw new Error("Unsupported decision history.");
    for (const raw of decisions) {
      const decision = normalizeDecisionList([raw])[0];
      if (!decision || !validateDecision(decision).valid) throw new Error("Unsupported decision.");
      const date = dateOnly(decision.updated_date) || dateOnly(decision.created_date) || decision.review_date;
      if (!date) throw new Error("Decision has no valid recorded date.");
      entries.push({
        id: `decision:${decision.id}`,
        source: "Decision Workspace",
        href: `${projectPath}/decisions`,
        date,
        title: decision.title,
        status: decision.status,
      });
    }
  } catch {
    unavailable.push("Decision Workspace");
  }
  entries.sort((a, b) => b.date.localeCompare(a.date) || a.source.localeCompare(b.source) || a.title.localeCompare(b.title));
  return { project_id: String(project.id), project_version: project.updated_date || null, entries, unavailable };
}

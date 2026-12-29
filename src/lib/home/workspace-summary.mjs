// Pure helpers for the signed-in home. Everything here is derived from the
// owner-scoped rows already loaded; nothing is estimated or invented.
import { DECISION_STATUSES } from '../decision-workspace.mjs';

function validTime(...values) {
  for (const value of values) {
    if (typeof value !== 'string' && !(value instanceof Date)) continue;
    const time = new Date(value).getTime();
    if (Number.isFinite(time)) return time;
  }
  return null;
}

const text = value => (typeof value === 'string' ? value.trim() : '');
const list = value => (Array.isArray(value) ? value.filter(Boolean) : []);

/**
 * Projects, saved papers and searches as one activity list, newest first.
 * Rows without a usable timestamp keep their input order and go last.
 */
/** @param {{projects?: any[], papers?: any[], searches?: any[]}} [sources] */
export function buildContinueItems({ projects, papers, searches } = {}, { limit = 6 } = {}) {
  const rows = [
    ...list(projects).map(project => project.id && ({
      key: `project:${project.id}`,
      type: 'Project',
      title: text(project.title) || 'Untitled project',
      to: `/projects/${encodeURIComponent(project.id)}`,
      time: validTime(project.updated_date, project.created_date),
      detail: text(project.status),
    })),
    ...list(papers).map(paper => {
      const title = text(paper.title) || 'Untitled paper';
      return {
        key: `paper:${(text(paper.doi) || (title === 'Untitled paper' ? String(paper.id) : title)).toLowerCase()}`,
        type: 'Paper',
        title,
        to: paper.id ? `/library?focus=${encodeURIComponent(paper.id)}` : '/library',
        time: validTime(paper.updated_date, paper.created_date),
        detail: [paper.year, paper.project_id ? 'In a project' : 'Not in a project'].filter(Boolean).join(', '),
      };
    }),
    ...list(searches).map(search => text(search.query) && ({
      key: `search:${text(search.query).toLowerCase()}`,
      type: 'Search',
      title: text(search.query),
      to: `/home?q=${encodeURIComponent(text(search.query))}`,
      time: validTime(search.created_date),
      detail: '',
    })),
  ].filter(Boolean);

  rows.sort((a, b) => (b.time ?? -Infinity) - (a.time ?? -Infinity));
  const seen = new Set();
  return rows.filter(row => !seen.has(row.key) && seen.add(row.key)).slice(0, limit);
}

/** A loaded page that is full may hide more rows, so show it as "20+". */
export function countLabel(count, pageSize) {
  return count >= pageSize ? `${pageSize}+` : String(count);
}

/** Decisions the researcher recorded and has not yet decided. */
export function countPlanningDecisions(projects) {
  return list(projects).reduce((total, project) => total
    + list(project.decision_records).filter(record => record.status === DECISION_STATUSES[0]).length, 0);
}

/**
 * The four plain steps of a project, read from what is recorded on it. A step
 * is "done" only when the record exists; nothing judges the research itself.
 * Pass papers as null when saved papers could not be loaded.
 */
export function buildProjectSteps(project, papers) {
  const base = `/projects/${encodeURIComponent(project.id)}`;
  const linked = papers === null ? null : list(papers).filter(paper => paper.project_id === project.id);
  const annotations = project.evidence_matrix?.annotations || {};
  const judged = (linked || []).filter(paper => text(annotations[paper.id]?.stance)).length;
  const decisions = list(project.decision_records).length;
  return [
    { label: 'Write the question', done: Boolean(text(project.goal)), info: '', to: `${base}?tab=overview`, action: 'Write your question' },
    { label: 'Collect sources', done: Boolean(linked?.length), info: linked === null ? 'Unavailable' : counted(linked.length), to: `${base}?tab=sources`, action: 'Add sources' },
    { label: 'Check the sources', done: Boolean(linked?.length) && judged === linked.length, info: linked?.length ? `${judged} of ${linked.length} checked` : '', to: `${base}?tab=sources`, action: 'Continue checking sources' },
    { label: 'Record your decision', done: decisions > 0, info: '', to: `${base}/decisions`, action: 'Record your decision' },
  ];
}
const counted = count => (count ? `${count} saved` : '');

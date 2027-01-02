import { readWorkbench } from './product-workbench.mjs';
import { describeWorkflowSchedule, nextScheduledDay } from './workflow-schedule.mjs';

const MAX_PROJECTS = 1000;
const MAX_RUNS_PER_PROJECT = 50;
const uuid = value => typeof value === 'string'
  && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

function validRuns(value) {
  const records = Array.isArray(value) ? value : [];
  const counts = new Map();
  for (const run of records) if (uuid(run?.id)) counts.set(run.id, (counts.get(run.id) || 0) + 1);
  const valid = records.filter(run => run && typeof run === 'object' && uuid(run.id) && counts.get(run.id) === 1
      && typeof run.created_at === 'string' && !Number.isNaN(Date.parse(run.created_at))
      && Array.isArray(run.task_ids)
      && run.task_ids.length > 0 && run.task_ids.length <= 20
      && run.task_ids.every(uuid)
      && new Set(run.task_ids).size === run.task_ids.length)
    .map(run => ({
      id: run.id,
      createdAt: run.created_at,
      taskCount: run.task_ids.length,
      scheduled: typeof run.scheduled_for === 'string',
    }))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id));
  return { runs: valid.slice(0, MAX_RUNS_PER_PROJECT), ignored: records.length - valid.length + (value != null && !Array.isArray(value) ? 1 : 0), truncated: Math.max(0, valid.length - MAX_RUNS_PER_PROJECT) };
}

/**
 * Converts only owner-scoped Project rows retrieved by the authenticated
 * Project facade into a display model. Never accepts arbitrary cross-user IDs
 * from the URL, and treats a workflow as scheduled only when its owner saved a
 * schedule.
 */
export function summarizeTaskAutomations(projects, today = new Date().toISOString().slice(0, 10)) {
  if (!Array.isArray(projects)) throw new Error('Project list is unavailable.');
  const rows = [];
  let totalWorkflows = 0;
  let scheduledWorkflows = 0;
  let totalRuns = 0;
  let unreadableProjects = 0;
  let ignoredRuns = 0;
  let truncatedRuns = 0;
  for (const project of projects.slice(0, MAX_PROJECTS)) {
    if (!project || !uuid(project.id)) continue;
    const { runs, ignored, truncated } = validRuns(project.product_workflow_runs);
    ignoredRuns += ignored;
    truncatedRuns += truncated;
    let workflows = [];
    let error = '';
    try {
      workflows = readWorkbench(project, 'workflows').records.map(record => ({
        id: record.id,
        title: record.title,
        schedule: describeWorkflowSchedule(record),
        nextRun: nextScheduledDay(record, today),
        steps: record.steps.split('\n').map(step => step.trim()).filter(Boolean),
      }));
    } catch {
      error = 'Saved workflow records need review in this project.';
      unreadableProjects += 1;
    }
    if (workflows.length === 0 && runs.length === 0 && !error) continue;
    rows.push({
      id: project.id,
      title: typeof project.title === 'string' && project.title.trim() ? project.title : 'Untitled project',
      workflows,
      runs,
      error,
    });
    totalWorkflows += workflows.length;
    scheduledWorkflows += workflows.filter(workflow => workflow.nextRun).length;
    totalRuns += runs.length;
  }
  return {
    projects: rows,
    totalWorkflows,
    scheduledWorkflows,
    visibleRuns: totalRuns,
    unreadableProjects,
    ignoredRuns,
    truncatedRuns,
    truncated: projects.length >= MAX_PROJECTS,
  };
}

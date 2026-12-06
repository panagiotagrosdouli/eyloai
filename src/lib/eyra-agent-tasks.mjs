import { normalizeCalendarEvent } from './calendar-domain.mjs';
import { readWorkbench, validateWorkbenchRecord, workbenchPatch } from './product-workbench.mjs';
import { normalizeLifeTask } from './life-domain.mjs';

// Only offer bounded text suggestions. Never interpret report text as commands.
export function suggestAgentTasks(markdown) {
  if (typeof markdown !== 'string' || markdown.length > 100000) return [];
  const lines = markdown.split(/\r?\n/);
  let inActions = false, inFence = false;
  const titles = [];
  for (const line of lines) {
    if (/^\s*(?:```|~~~)/.test(line)) { inFence = !inFence; continue; }
    if (inFence) continue;
    if (/^\s*#{1,6}\s/.test(line)) {
      inActions = /next steps|priority actions|this week's actions|action plan|application checklist/i.test(line);
      continue;
    }
    if (!inActions) continue;
    const match = /^\s*(?:[-*+]\s+|\d+[.)]\s+)(?:\[[ xX]\]\s*)?(.+)$/.exec(line);
    if (!match) continue;
    const title = match[1].replace(/\*\*/g, '').trim();
    if (title && title.length <= 160 && !titles.includes(title)) titles.push(title);
    if (titles.length >= 8) break;
  }
  return titles;
}
export function buildAgentTask({title, priority, due_date, kind, query}) {
  if (!['research','funding','collaboration','grant','startup'].includes(kind)) throw new Error('Unknown specialist agent.');
  if (typeof query !== 'string' || !query.trim() || query.length > 500) throw new Error('Invalid original question.');
  return normalizeLifeTask({title, priority, due_date, status:'todo', recurrence:'none', kind:'task', area:kind === 'startup' ? 'work' : 'research', description:'Reviewed EYRA '+kind+' agent suggestion. AI draft; verify independently. Original question: '+query});
}

export function buildAgentWorkflow(project, titles, title, id) {
  if (!Array.isArray(titles) || !titles.length || titles.length > 8 || titles.some(item => typeof item !== 'string' || !item.trim() || item.length > 160 || /[\r\n]/.test(item))) throw new Error('Review one to eight single-line task titles.');
  const current = readWorkbench(project, 'workflows');
  const record = validateWorkbenchRecord('workflows', {version:1,id,title,steps:titles.map(item=>item.trim()).join('\n')});
  return workbenchPatch(project,'workflows',{...current,records:[...current.records,record]});
}

/** An explicit floating calendar date, not a model-inferred deadline. */
export function buildAgentMilestone({title, due_date, kind, query}, project = null) {
  const task = buildAgentTask({title, priority:'normal', due_date, kind, query});
  if (!task.due_date) throw new Error('Choose a milestone date.');
  const start = new Date(task.due_date + 'T00:00:00Z');
  const end = new Date(start.getTime() + 86400000);
  return normalizeCalendarEvent({
    title: task.title, description: task.description,
    all_day: true, start_at: start.toISOString(), end_at: end.toISOString(),
    reminder_at: null, recurrence: 'none',
    project_id: project?.id || null, project_title: project?.title || '',
  });
}

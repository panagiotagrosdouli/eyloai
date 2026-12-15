const WORKSPACE_SOURCE_LABELS = Object.freeze({
  projects: 'Recent projects',
  notes: 'Recent notes',
  tasks: "Today's tasks",
  goals: 'Study planner',
  events: 'Calendar',
  decks: 'Flashcards',
  papers: 'Saved research',
  activity: 'Recent activity',
});

/** Return readable section names without exposing backend error details. */
export function describeWorkspaceSourceFailures(failedSources) {
  const uniqueSources = [...new Set(Array.isArray(failedSources) ? failedSources : [])];
  const labels = uniqueSources.map((source) => typeof source === 'string'
    && Object.hasOwn(WORKSPACE_SOURCE_LABELS, source)
    ? WORKSPACE_SOURCE_LABELS[source]
    : 'Another workspace section');
  return labels.length ? labels.join(', ') : '';
}


const RECORD_ROUTES = Object.freeze({
  projects: '/projects',
  notes: '/notes',
  life_tasks: '/life',
  life_goals: '/life/goals',
  study_flashcard_decks: '/flashcards',
  calendar_events: '/calendar',
  saved_papers: '/library',
});
const SOURCE_TYPES = Object.freeze({
  projects: 'projects',
  notes: 'notes',
  tasks: 'life_tasks',
  goals: 'life_goals',
  events: 'calendar_events',
  decks: 'study_flashcard_decks',
  papers: 'saved_papers',
});
const RECORD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Activity rows have their own IDs; only entity_id identifies the actual record.
 * Life supports exact private task focus for every area, unlike Study Planner.
 */
export function workspaceRecordHref(kind, item) {
  const type = kind === 'activity' ? item?.entity_type : SOURCE_TYPES[kind];
  if (!Object.hasOwn(RECORD_ROUTES, type)) return '/activity';
  const route = RECORD_ROUTES[type];
  const id = kind === 'activity' ? item?.entity_id : item?.id;
  if (item?.action === 'deleted' || type === 'saved_papers' || !RECORD_ID.test(String(id || ''))) return route;
  return type === 'projects' ? route + '/' + encodeURIComponent(id) : route + '?focus=' + encodeURIComponent(id);
}

/** Include ongoing timed events and all-day events on the viewer's local date.
 * The calendar stores all-day events as UTC date boundaries, with exclusive end.
 * @param {any[]} events
 * @param {Date} [now]
 */
export function selectDashboardEvents(events, now = new Date()) {
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const instant = now.getTime();
  return events.filter(event => {
    const start = Date.parse(event?.start_at), end = Date.parse(event?.end_at);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return false;
    return event.all_day === true ? end > todayUtc : end > instant;
  }).sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at)).slice(0, 4);
}

/**
 * Each source gets an independent deadline and the same captured account.
 * Rejected, malformed and expired requests are not represented as empty results.
 * Aborting stops waiting; the underlying owner-bound repository read may finish
 * later, but it can no longer update this dashboard.
 * @param {Array<[string, (ownerId: string, today: string) => Promise<any[]>]>} sources
 * @param {{ownerId: string, today: string, timeoutMs?: number, signal?: AbortSignal}} options
 */
export async function loadWorkspaceDashboardSources(sources, { ownerId, today, timeoutMs = 12000, signal }) {
  const results = await Promise.allSettled(sources.map(async ([, load]) => {
    if (!ownerId || signal?.aborted) throw new Error('Workspace request cancelled.');
    let timer;
    let onAbort;
    try {
      const result = await Promise.race([
        Promise.resolve().then(() => load(ownerId, today)),
        new Promise((_, reject) => {
          onAbort = () => reject(new Error('Workspace request cancelled.'));
          signal?.addEventListener('abort', onAbort, { once: true });
          timer = setTimeout(() => reject(new Error('Workspace source timed out.')), timeoutMs);
        }),
      ]);
      if (!Array.isArray(result)) throw new Error('Invalid workspace source response.');
      return result;
    } finally {
      clearTimeout(timer);
      if (onAbort) signal?.removeEventListener('abort', onAbort);
    }
  }));
  /** @type {Record<string, any[]>} */
  const data = {};
  /** @type {string[]} */
  const failed = [];
  results.forEach((result, index) => {
    const key = sources[index][0];
    if (result.status === 'fulfilled') data[key] = result.value;
    else failed.push(key);
  });
  return { data, failed };
}

const PRIORITY_RANK = Object.freeze({ urgent: 0, high: 1, normal: 2, low: 3 });

/** Rank only loaded, open tasks due on the selected local day. */
export function selectDashboardTasks(tasks, today) {
  if (!Array.isArray(tasks) || typeof today !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return [];
  const rank = task => Object.hasOwn(PRIORITY_RANK, task.priority) ? PRIORITY_RANK[task.priority] : PRIORITY_RANK.normal;
  return tasks.filter(task => task && typeof task.id === 'string' && task.id.trim()
    && task.due_date === today && task.completed !== true
    && !['done', 'complete', 'completed'].includes(String(task.status || '').toLowerCase()))
    .sort((a, b) => rank(a) - rank(b)
      || Number(b.status === 'in_progress') - Number(a.status === 'in_progress')
      || a.id.localeCompare(b.id));
}

/**
 * Explainable shortcuts from available saved records, not AI predictions.
 * The source lists are bounded; absence of a suggestion is not proof of no work.
 */
export function buildDashboardFocus(data = {}, failed = [], today, now = new Date()) {
  const available = key => !failed.includes(key) && Array.isArray(data[key]);
  const items = [];
  if (available('tasks')) {
    for (const task of selectDashboardTasks(data.tasks, today).slice(0, 2)) {
      const priority = Object.hasOwn(PRIORITY_RANK, task.priority) ? task.priority : null;
      items.push({
        key: 'task:' + task.id, kind: 'task', title: task.title || 'Untitled task',
        detail: priority ? 'Due today · ' + priority + ' priority' : 'Due today',
        href: workspaceRecordHref('tasks', task),
      });
    }
  }
  if (available('events')) {
    const event = selectDashboardEvents(data.events, now)[0];
    if (event) items.push({ key: 'event:' + event.id, kind: 'event', title: event.title || 'Untitled event',
      detail: 'Upcoming or ongoing calendar event', href: workspaceRecordHref('events', event) });
  }
  if (available('projects')) {
    const project = data.projects.find(item => item && typeof item.id === 'string' && item.id.trim()
      && ['active', 'planning'].includes(item.status));
    if (project) items.push({ key: 'project:' + project.id, kind: 'project', title: project.title || 'Untitled project',
      detail: 'Recently updated active or planning project', href: workspaceRecordHref('projects', project) });
  }
  return { items, incomplete: ['tasks', 'events', 'projects'].some(key => !available(key)) };
}

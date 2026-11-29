const TYPES = new Set(['read', 'write', 'discover', 'connect', 'review', 'admin']);

export function projectMissionCacheKey(ownerId, projectId, date = new Date(), projectRevision = '') {
  if (typeof ownerId !== 'string' || !ownerId.trim()
    || typeof projectId !== 'string' || !projectId.trim()) return null;
  // The revision is a one-way digest so project content never appears in localStorage keys.
  const revision = String(projectRevision ?? '');
  let hash = 0xcbf29ce484222325n;
  for (let offset = 0; offset < revision.length; offset += 1) {
    hash ^= BigInt(revision.charCodeAt(offset));
    hash = BigInt.asUintN(64, hash * 0x100000001b3n);
  }
  return `eyra_daily_missions_${encodeURIComponent(ownerId)}_${encodeURIComponent(projectId)}_${date.toDateString()}_${hash.toString(16).padStart(16, '0')}`;
}

export function projectMissionProgressKey(ownerId, date = new Date()) {
  if (typeof ownerId !== 'string' || !ownerId.trim()) return null;
  return `eyra_missions_done_${encodeURIComponent(ownerId)}_${date.toDateString()}`;
}

export function projectMissionCompletionKey(projectId, task, index) {
  if (typeof projectId !== 'string' || !projectId.trim()
    || !Number.isSafeInteger(index) || index < 0
    || typeof task?.task !== 'string' || !TYPES.has(task?.type)
    || !Number.isSafeInteger(task?.minutes)) return null;

  // Keep the task text out of localStorage while preventing a regenerated task
  // at the same list position from inheriting yesterday's completion flag.
  const content = `${task.task.trim()}\u0000${task.type}\u0000${task.minutes}\u0000${task.project_area || ''}`;
  let hash = 0xcbf29ce484222325n;
  for (let offset = 0; offset < content.length; offset += 1) {
    hash ^= BigInt(content.charCodeAt(offset));
    hash = BigInt.asUintN(64, hash * 0x100000001b3n);
  }
  return `${encodeURIComponent(projectId)}_${index}_${hash.toString(16).padStart(16, '0')}`;
}

export function normalizeProjectMissionTasks(value) {
  const tasks = Array.isArray(value) ? value : value?.tasks;
  if (!Array.isArray(tasks) || tasks.length < 4 || tasks.length > 5) {
    throw new Error('EYRA returned an incomplete project task list. Try again.');
  }

  return tasks.map((task) => {
    const text = typeof task?.task === 'string' ? task.task.trim() : '';
    const area = typeof task?.project_area === 'string' ? task.project_area.trim() : '';
    if (!text || text.length > 240 || !TYPES.has(task?.type)
      || !Number.isSafeInteger(task?.minutes) || task.minutes < 15 || task.minutes > 45
      || area.length > 100) {
      throw new Error('EYRA returned an incomplete project task list. Try again.');
    }
    return { task: text, type: task.type, minutes: task.minutes, project_area: area };
  });
}

export function readProjectMissionCache(serialized) {
  if (typeof serialized !== 'string' || serialized.length > 32_768) return null;
  try {
    return normalizeProjectMissionTasks(JSON.parse(serialized));
  } catch {
    return null;
  }
}

export function readProjectMissionProgress(serialized) {
  if (typeof serialized !== 'string' || serialized.length > 32_768) return {};
  try {
    const value = JSON.parse(serialized);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value)
      .filter(([key, done]) => /^(?:[a-z0-9_.%~-]{1,220}_\d+_[a-f0-9]{16}|[a-z0-9_-]{1,160}_\d+)$/i.test(key) && done === true)
      .slice(0, 100));
  } catch {
    return {};
  }
}

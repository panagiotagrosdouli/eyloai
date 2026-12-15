const MISSION_TYPES = new Set(['read', 'discover', 'connect', 'write', 'review']);

function boundedText(value, maximum) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text && text.length <= maximum ? text : null;
}

/** Reject malformed model output instead of displaying or caching a false success. */
export function normalizeDailyMission(value) {
  const headline = boundedText(value?.headline, 180);
  const motivation = boundedText(value?.motivation, 300);
  if (!headline || !motivation || !Array.isArray(value?.tasks) || value.tasks.length !== 3) {
    throw new Error('EYRA returned a mission that did not match the required structure. Try again.');
  }

  const tasks = Array.from(value.tasks, (task) => {
    const text = boundedText(task?.task, 240);
    if (!text || !MISSION_TYPES.has(task?.type)
      || !Number.isSafeInteger(task?.estimated_minutes)
      || task.estimated_minutes < 10 || task.estimated_minutes > 30) {
      throw new Error('EYRA returned a mission that did not match the required structure. Try again.');
    }
    return { task: text, type: task.type, estimated_minutes: task.estimated_minutes };
  });

  return { headline, tasks, motivation };
}

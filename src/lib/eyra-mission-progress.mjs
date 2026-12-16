function fingerprintMission(mission) {
  if (!mission || typeof mission !== 'object' || !Array.isArray(mission.tasks)
    || mission.tasks.length !== 3) return null;
  const tasks = mission.tasks.map(task => {
    if (!task || typeof task !== 'object' || typeof task.task !== 'string'
      || typeof task.type !== 'string' || !Number.isFinite(task.estimated_minutes)) return null;
    return [task.task.trim(), task.type, task.estimated_minutes];
  });
  if (tasks.some(task => task === null)) return null;

  // The local key stores only a compact fingerprint, not potentially private task text.
  const input = JSON.stringify(tasks);
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < input.length; index += 1) {
    const code = input.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193);
    second = Math.imul(second ^ (code + index), 0x85ebca6b);
  }
  return `${(first >>> 0).toString(16).padStart(8, '0')}${(second >>> 0).toString(16).padStart(8, '0')}`;
}

export function missionProgressKey(ownerId, mission, date = new Date()) {
  if (typeof ownerId !== 'string' || !ownerId.trim()) return null;
  const fingerprint = fingerprintMission(mission);
  if (!fingerprint) return null;
  return `eylo_mission_completed_v2_${encodeURIComponent(ownerId)}_${date.toDateString()}_${fingerprint}`;
}

export function readMissionProgress(serialized, taskCount = 3) {
  if (typeof serialized !== 'string' || !Number.isSafeInteger(taskCount) || taskCount < 0 || taskCount > 20) {
    return {};
  }
  try {
    const value = JSON.parse(serialized);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Array.from({ length: taskCount }, (_, index) => String(index))
      .filter(key => value[key] === true)
      .map(key => [key, true]));
  } catch {
    return {};
  }
}

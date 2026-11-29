export function missionProgressKey(ownerId, date = new Date()) {
  if (typeof ownerId !== 'string' || !ownerId.trim()) return null;
  return `eylo_mission_completed_${encodeURIComponent(ownerId)}_${date.toDateString()}`;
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

const FUTURE_ME_KEY = 'primary';

function normalizeGoal(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const text = typeof value.text === 'string' ? value.text.trim() : '';
  if (!text) return null;
  return {
    ...value,
    text,
    timeframe: typeof value.timeframe === 'string' && value.timeframe.trim()
      ? value.timeframe.trim()
      : '3 Years',
    motivation: typeof value.motivation === 'string' ? value.motivation.trim() : '',
    future_me_key: FUTURE_ME_KEY,
  };
}

function assertOwner(ownerId) {
  if (typeof ownerId !== 'string' || !ownerId.trim()) {
    throw new Error('A signed-in account is required to save Future Me.');
  }
  return ownerId;
}

export async function loadFutureMeGoal(repository, ownerId) {
  const owner = assertOwner(ownerId);
  const rows = await repository.filter({ future_me_key: FUTURE_ME_KEY }, '-updated_date', 1, owner);
  return normalizeGoal(rows?.[0]);
}

export async function saveFutureMeGoal(repository, ownerId, value) {
  const owner = assertOwner(ownerId);
  const goal = normalizeGoal(value);
  if (!goal) throw new Error('Choose or describe a Future Me goal before saving.');

  const existing = await loadFutureMeGoal(repository, owner);
  return existing?.id
    ? repository.update(existing.id, goal, owner)
    : repository.create(goal, owner);
}

export async function removeFutureMeGoal(repository, ownerId) {
  const owner = assertOwner(ownerId);
  const existing = await loadFutureMeGoal(repository, owner);
  if (!existing?.id) return false;
  await repository.delete(existing.id, owner);
  return true;
}

export function futureMeLocalKey(ownerId) {
  return `eyra_future_me_goal:${encodeURIComponent(String(ownerId || 'unknown'))}`;
}

export function readLocalFutureMeGoal(storage, ownerId) {
  try {
    const raw = storage?.getItem(futureMeLocalKey(ownerId));
    return raw ? normalizeGoal(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeLocalFutureMeGoal(storage, ownerId, value) {
  const goal = normalizeGoal(value);
  if (!goal) return false;
  try {
    storage?.setItem(futureMeLocalKey(ownerId), JSON.stringify(goal));
    return true;
  } catch {
    return false;
  }
}

export function removeLocalFutureMeGoal(storage, ownerId) {
  try {
    storage?.removeItem(futureMeLocalKey(ownerId));
    return true;
  } catch {
    return false;
  }
}

export function normalizeFutureMeGoal(value) {
  return normalizeGoal(value);
}

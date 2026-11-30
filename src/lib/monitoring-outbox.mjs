export const MONITORING_OUTBOX_KEY = 'eylo_monitoring_outbox_v1';

function readQueue(storage) {
  try {
    const value = JSON.parse(storage.getItem(MONITORING_OUTBOX_KEY) || '[]');
    return Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];
  } catch {
    return [];
  }
}

function writeQueue(storage, queue) {
  storage.setItem(MONITORING_OUTBOX_KEY, JSON.stringify(queue));
}

export function enqueueMonitoringWrite(storage, entry) {
  if (!entry?.ownerId || !entry?.operationId || !entry?.itemId
      || !['create', 'update', 'delete'].includes(entry.operation)) {
    throw new Error('A valid owner-scoped monitoring write is required.');
  }
  const queue = readQueue(storage);
  if (!queue.some(item => item.operationId === entry.operationId)) {
    queue.push({ ...entry, attempts: 0, retryAt: 0 });
    writeQueue(storage, queue);
  }
  return queue.length;
}

export function pendingMonitoringWrites(storage, ownerId = null) {
  return readQueue(storage).filter(item => !ownerId || item.ownerId === ownerId);
}

export async function flushMonitoringWrites({ storage, ownerId, repositories, isOwner, now = Date.now() }) {
  if (!ownerId || !isOwner(ownerId)) return { saved: 0, pending: pendingMonitoringWrites(storage, ownerId).length };
  let queue = readQueue(storage);
  let saved = 0;
  const blockedItems = new Set();

  for (const item of queue) {
    if (item.ownerId !== ownerId || blockedItems.has(item.itemId) || Number(item.retryAt || 0) > now) continue;
    if (!isOwner(ownerId)) break;
    const repository = repositories[item.bucket];
    if (!repository) {
      blockedItems.add(item.itemId);
      continue;
    }
    try {
      if (item.operation === 'create') {
        await repository.create({ ...item.payload, id: item.itemId }, ownerId);
      } else if (item.operation === 'update') {
        await repository.update(item.itemId, item.patch, ownerId);
      } else {
        await repository.delete(item.itemId, ownerId);
      }
      if (!isOwner(ownerId)) break;
      queue = queue.filter(candidate => candidate.operationId !== item.operationId);
      writeQueue(storage, queue);
      saved += 1;
    } catch {
      blockedItems.add(item.itemId);
      queue = queue.map(candidate => candidate.operationId === item.operationId
        ? { ...candidate, attempts: Number(candidate.attempts || 0) + 1,
          retryAt: now + Math.min(60 * 60 * 1000, 1000 * (2 ** Math.min(Number(candidate.attempts || 0), 12))) }
        : candidate);
      writeQueue(storage, queue);
    }
  }

  return { saved, pending: pendingMonitoringWrites(storage, ownerId).length };
}

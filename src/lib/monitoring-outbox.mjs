export const MONITORING_OUTBOX_KEY = 'eylo_monitoring_outbox_v1';
const MAX_QUEUE_ITEMS = 500;
const MAX_ENTRY_BYTES = 256 * 1024;
const BUCKETS = new Set(['watchlists', 'discoveries', 'notifications']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validEntry(item) {
  return Boolean(item && typeof item === 'object' && !Array.isArray(item)
    && typeof item.ownerId === 'string' && item.ownerId
    && typeof item.operationId === 'string' && item.operationId
    && UUID.test(item.itemId) && BUCKETS.has(item.bucket)
    && ['create', 'update', 'delete'].includes(item.operation));
}

// Never replace an unreadable or malformed durable queue with a new empty one.
function readQueueForWrite(storage) {
  const raw = storage.getItem(MONITORING_OUTBOX_KEY);
  const value = raw === null ? [] : JSON.parse(raw);
  if (!Array.isArray(value) || value.length > MAX_QUEUE_ITEMS || !value.every(validEntry)) {
    throw new Error('The local monitoring retry queue is invalid.');
  }
  return value;
}

function readQueue(storage) {
  try {
    const value = JSON.parse(storage.getItem(MONITORING_OUTBOX_KEY) || '[]');
    return Array.isArray(value) ? value.filter(validEntry).slice(-MAX_QUEUE_ITEMS) : [];
  } catch {
    return [];
  }
}

function writeQueue(storage, queue) {
  storage.setItem(MONITORING_OUTBOX_KEY, JSON.stringify(queue));
}

// The durable queue is shared by accounts on this browser. Operation IDs
// are idempotency keys within an owner, not permission to mutate other owners.
function sameOperation(candidate, target) {
  return candidate.ownerId === target.ownerId && candidate.operationId === target.operationId;
}

// Separate buckets represent different tables; a UUID alone is not a record key.
// Both queue traversal paths already restrict operations to the active owner.
function recordKey(item) {
  return `${item.bucket}:${item.itemId}`;
}

function removeQueuedOperation(storage, target) {
  const current = readQueueForWrite(storage);
  writeQueue(storage, current.filter(item => !sameOperation(item, target)));
}

function updateQueuedOperation(storage, target, update) {
  const current = readQueueForWrite(storage);
  writeQueue(storage, current.map(item => sameOperation(item, target) ? update(item) : item));
}

export function enqueueMonitoringWrite(storage, entry) {
  if (!validEntry(entry)
    || (entry.operation === 'create' && (!entry.payload || typeof entry.payload !== 'object' || Array.isArray(entry.payload)))
    || (entry.operation === 'update' && (!entry.patch || typeof entry.patch !== 'object' || Array.isArray(entry.patch)))) {
    throw new Error('A valid owner-scoped monitoring write is required.');
  }
  if (new TextEncoder().encode(JSON.stringify(entry)).byteLength > MAX_ENTRY_BYTES) {
    throw new Error('Monitoring write exceeds the local retry queue limit.');
  }
  const queue = readQueueForWrite(storage);
  if (!queue.some(item => sameOperation(item, entry))) {
    if (queue.length >= MAX_QUEUE_ITEMS) throw new Error('The local monitoring retry queue is full.');
    queue.push({ ...entry, attempts: 0, retryAt: 0 });
    writeQueue(storage, queue);
  }
  return queue.length;
}

export function pendingMonitoringWrites(storage, ownerId = null) {
  return readQueue(storage).filter(item => !ownerId || item.ownerId === ownerId);
}

export function monitoringOutboxStatus(storage, ownerId) {
  try {
    const parsed = readQueueForWrite(storage);
    const entries = parsed.filter(item => validEntry(item) && item.ownerId === ownerId);
    return {
      available: true,
      pending: entries.length,
      remoteFailed: entries.some(item => Number(item.attempts || 0) > 0),
    };
  } catch {
    return { available: false, pending: 0, remoteFailed: false };
  }
}

export function nextMonitoringRetryAt(storage, ownerId) {
  if (!ownerId) return null;
  const queue = pendingMonitoringWrites(storage, ownerId);
  const pendingDiscoveries = new Set(queue
    .filter(item => item.bucket === 'discoveries' && item.operation === 'create')
    .map(item => item.itemId));
  const seenItems = new Set();
  let earliest = null;
  for (const item of queue) {
    // Match flush ordering: later writes and dependent notifications cannot
    // drive retries while their predecessor is still queued.
    const key = recordKey(item);
    if (seenItems.has(key)) continue;
    seenItems.add(key);
    if (item.bucket === 'notifications' && item.operation === 'create'
        && pendingDiscoveries.has(item.payload?.discoveryId)) continue;
    if (!(Number(item.attempts || 0) > 0)) continue;
    const retryAt = Number(item.retryAt || 0);
    if (Number.isFinite(retryAt) && retryAt > 0 && (earliest === null || retryAt < earliest)) {
      earliest = retryAt;
    }
  }
  return earliest;
}

/** Overlay queued local writes on a remote snapshot so a failed sync is visible and recoverable. */
export function overlayPendingMonitoringWrites(collections, storage, ownerId) {
  const result = Object.fromEntries(Object.entries(collections).map(([key, rows]) => [key, [...rows]]));
  for (const item of pendingMonitoringWrites(storage, ownerId)) {
    const rows = result[item.bucket];
    if (!rows) continue;
    const index = rows.findIndex(row => row?.id === item.itemId);
    if (item.operation === 'delete') {
      if (index >= 0) rows.splice(index, 1);
    } else if (item.operation === 'update') {
      if (index >= 0) rows[index] = { ...rows[index], ...item.patch };
    } else if (index < 0) {
      rows.unshift({ ...item.payload, id: item.itemId });
    } else if (item.operation === 'create') {
      rows[index] = { ...rows[index], ...item.payload, id: item.itemId };
    }
  }
  return result;
}

export async function flushMonitoringWrites({ storage, ownerId, repositories, isOwner, now = undefined, clock = now === undefined ? Date.now : () => now }) {
  const startedAt = now ?? clock();
  if (!ownerId || !isOwner(ownerId)) return { saved: 0, pending: pendingMonitoringWrites(storage, ownerId).length };
  let queue = readQueueForWrite(storage);
  let saved = 0;
  const blockedItems = new Set();

  for (const item of queue) {
    if (item.ownerId !== ownerId) continue;
    const key = recordKey(item);
    if (blockedItems.has(key)) continue;
    if (Number(item.retryAt || 0) > startedAt) {
      // Preserve record order while an earlier operation waits for its retry.
      blockedItems.add(key);
      continue;
    }
    if (!isOwner(ownerId)) break;
    // Notification records may point at a discovery created in the same
    // monitoring run. Keep that dependent write queued until the discovery
    // has a durable receipt; otherwise an offline retry can leave an orphan
    // notification because the two rows have different queue item IDs.
    if (item.bucket === 'notifications' && item.operation === 'create'
        && typeof item.payload?.discoveryId === 'string'
        && queue.some(candidate => candidate.ownerId === ownerId
          && candidate.bucket === 'discoveries'
          && candidate.operation === 'create'
          && candidate.itemId === item.payload.discoveryId)) {
      // Updates and deletes must not overtake this deferred create either.
      blockedItems.add(key);
      continue;
    }
    const repository = repositories[item.bucket];
    if (!repository) {
      blockedItems.add(key);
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
      queue = queue.filter(candidate => !sameOperation(candidate, item));
      removeQueuedOperation(storage, item);
      saved += 1;
    } catch {
      blockedItems.add(key);
      const failedAt = Math.max(startedAt, clock());
      const backoff = candidate => ({
        ...candidate,
        attempts: Number(candidate.attempts || 0) + 1,
        retryAt: failedAt + Math.min(60 * 60 * 1000, 1000 * (2 ** Math.min(Number(candidate.attempts || 0), 12))),
      });
      queue = queue.map(candidate => sameOperation(candidate, item) ? backoff(candidate) : candidate);
      updateQueuedOperation(storage, item, backoff);
    }
  }

  return { saved, pending: pendingMonitoringWrites(storage, ownerId).length };
}

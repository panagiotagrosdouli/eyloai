const STORAGE_KEY = 'eylo:workspace-sync:v1';
const EVENT_NAME = 'eylo:workspace-change';
const OPERATIONS = new Set(['create', 'update', 'delete', 'clear']);

function validMessage(value) {
  return value && value.version === 1
    && typeof value.ownerId === 'string' && value.ownerId.length > 0 && value.ownerId.length <= 128
    && typeof value.table === 'string' && /^[a-z][a-z0-9_]{0,62}$/.test(value.table)
    && OPERATIONS.has(value.operation)
    && typeof value.sourceId === 'string' && value.sourceId.length <= 128
    && typeof value.eventId === 'string' && value.eventId.length <= 128;
}

export function createWorkspaceSync({ windowLike = globalThis.window, BroadcastChannelCtor = globalThis.BroadcastChannel } = {}) {
  const sourceId = globalThis.crypto?.randomUUID?.() || `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const subscribers = new Set();
  const seenEventIds = new Set();
  let channel = null;

  const deliver = (message) => {
    if (!validMessage(message) || seenEventIds.has(message.eventId)) return;
    seenEventIds.add(message.eventId);
    if (seenEventIds.size > 256) seenEventIds.delete(seenEventIds.values().next().value);
    for (const subscriber of subscribers) {
      if (!subscriber.ownerId || subscriber.ownerId === message.ownerId) subscriber.callback(message);
    }
  };

  if (windowLike && typeof BroadcastChannelCtor === 'function') {
    try {
      channel = new BroadcastChannelCtor('eylo-workspace-sync-v1');
      channel.addEventListener('message', event => deliver(event.data));
    } catch {
      channel = null;
    }
  }

  const onStorage = (event) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try { deliver(JSON.parse(event.newValue)); } catch { /* Ignore malformed cross-tab messages. */ }
  };
  windowLike?.addEventListener?.('storage', onStorage);

  return {
    sourceId,
    subscribe(callback, ownerId = null) {
      if (typeof callback !== 'function') throw new TypeError('A workspace sync callback is required.');
      const subscriber = { callback, ownerId };
      subscribers.add(subscriber);
      return () => { subscribers.delete(subscriber); };
    },
    publish({ ownerId, table, operation }) {
      const message = {
        version: 1,
        sourceId,
        eventId: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        ownerId,
        table,
        operation,
      };
      if (!validMessage(message)) return false;
      deliver(message);
      let sent = false;
      try { channel?.postMessage(message); sent = Boolean(channel); } catch { /* Fall back to storage if BroadcastChannel is blocked. */ }
      if (!sent) {
        try {
          const storage = windowLike?.localStorage;
          storage?.setItem(STORAGE_KEY, JSON.stringify(message));
          storage?.removeItem(STORAGE_KEY);
        } catch { /* Restricted storage does not prevent same-tab notifications. */ }
      }
      return true;
    },
    close() {
      subscribers.clear();
      seenEventIds.clear();
      windowLike?.removeEventListener?.('storage', onStorage);
      channel?.close?.();
    },
  };
}

export const workspaceSync = createWorkspaceSync();

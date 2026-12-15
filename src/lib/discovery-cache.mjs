// A bounded, process-local cache. Unscoped requests must never read or write it.
export function discoveryCacheKey(ownerId, profile) {
  return typeof ownerId === 'string' && ownerId.trim()
    ? JSON.stringify(['discovery', ownerId, profile])
    : null;
}

export function createDiscoveryCache({ ttlMs = 15 * 60 * 1000, maxEntries = 24, now = Date.now } = {}) {
  const entries = new Map();
  function pruneExpired(time) {
    for (const [key, entry] of entries) {
      if (time - entry.ts >= ttlMs) entries.delete(key);
    }
  }
  return {
    get(key) {
      pruneExpired(now());
      if (!key) return null;
      return entries.get(key)?.data ?? null;
    },
    set(key, data) {
      if (!key) return;
      const time = now();
      pruneExpired(time);
      entries.delete(key);
      entries.set(key, { data, ts: time });
      while (entries.size > maxEntries) entries.delete(entries.keys().next().value);
    },
  };
}

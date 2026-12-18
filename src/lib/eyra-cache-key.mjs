// Volatile EYRA caches must be scoped by authenticated user, day and exact inputs.
// Never use this key for localStorage/sessionStorage persistence.
export function makeEyraCacheKey(namespace, userId, scope, today = new Date()) {
  if (typeof namespace !== 'string' || !namespace.trim()) throw new TypeError('Cache namespace is required.');
  if (typeof userId !== 'string' || !userId.trim()) throw new TypeError('Authenticated user ID is required.');
  return JSON.stringify([namespace, userId, today.toISOString().slice(0, 10), scope]);
}

// Clear user-scoped values when the authenticated account changes in this tab.
export function resetEyraCacheForOwner(cache, currentOwnerId, nextOwnerId) {
  if (!(cache instanceof Map)) throw new TypeError('EYRA cache must be a Map.');
  if (typeof nextOwnerId !== 'string' || !nextOwnerId.trim()) {
    // An invalid or expired identity must not leave the previous owner's data resident.
    cache.clear();
    throw new TypeError('Authenticated user ID is required.');
  }
  if (currentOwnerId !== nextOwnerId) cache.clear();
  return nextOwnerId;
}

export function clearEyraCache(cache) {
  if (!(cache instanceof Map)) throw new TypeError('EYRA cache must be a Map.');
  cache.clear();
}

// Keep volatile personalized caches bounded and refresh recency on replacement.
export function rememberEyraCacheValue(cache, key, value, maxEntries = 12) {
  if (!(cache instanceof Map)) throw new TypeError('EYRA cache must be a Map.');
  if (typeof key !== 'string' || !key) throw new TypeError('EYRA cache key is required.');
  if (!Number.isInteger(maxEntries) || maxEntries < 1 || maxEntries > 100) {
    throw new RangeError('EYRA cache limit must be an integer between 1 and 100.');
  }
  cache.delete(key);
  cache.set(key, value);
  while (cache.size > maxEntries) cache.delete(cache.keys().next().value);
  return value;
}

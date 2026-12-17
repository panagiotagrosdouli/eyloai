// Build stable, collision-safe identities for provider records. Provider batches
// can overlap or repeat the same record in a single watchlist check.
const stableId = value => typeof value === 'string' && Boolean(value.trim()) && value === value.trim();

function discoveryKey(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
  const source = typeof item.source === 'string' ? item.source.trim() : '';
  const externalId = typeof item.externalId === 'string' || Number.isSafeInteger(item.externalId)
    ? String(item.externalId).trim() : '';
  return source && externalId ? JSON.stringify([source, externalId]) : null;
}

export function selectNewMonitoringDiscoveries(candidates, existing = []) {
  const known = new Set((Array.isArray(existing) ? existing : []).map(discoveryKey).filter(Boolean));
  return (Array.isArray(candidates) ? candidates : []).filter(item => {
    const key = discoveryKey(item);
    if (!key || known.has(key)) return false;
    known.add(key);
    return true;
  });
}

/** Return unsent high-priority discoveries that should be remembered as
 * intentionally muted while their category is disabled. */
export function selectHighPriorityNotificationSuppressions(discoveries, notifications = [], pendingWrites = [], disabledTypes = []) {
  const disabled = new Set(Array.isArray(disabledTypes) ? disabledTypes : []);
  const notifiedDiscoveryIds = new Set(
    (Array.isArray(notifications) ? notifications : [])
      .map(item => item?.discoveryId).filter(value => typeof value === 'string' && value),
  );
  const queuedDiscoveryIds = new Set(
    (Array.isArray(pendingWrites) ? pendingWrites : [])
      .filter(item => item?.bucket === 'notifications' && item?.operation === 'create')
      .map(item => item?.payload?.discoveryId)
      .filter(value => typeof value === 'string' && value),
  );
  const seen = new Set();
  return (Array.isArray(discoveries) ? discoveries : [])
    .filter(item => {
      const discoveryId = item?.id;
      if (item?.priority !== 'HIGH' || !disabled.has(item?.type)
          || item?.notificationSuppressed === true || !stableId(discoveryId)
          || seen.has(discoveryId) || notifiedDiscoveryIds.has(discoveryId)
          || queuedDiscoveryIds.has(discoveryId)) return false;
      seen.add(discoveryId);
      return true;
    })
    .map(item => item.id);
}

/** Recover notifications for saved discoveries when a previous local/remote
 * notification write failed. A stable notification ID is stored on the
 * discovery before persistence, so retries use the same idempotency key. */
export function selectMissingHighPriorityNotifications(discoveries, notifications = [], pendingWrites = []) {
  const notifiedDiscoveryIds = new Set(
    (Array.isArray(notifications) ? notifications : [])
      .map(item => item?.discoveryId).filter(value => typeof value === 'string' && value),
  );
  const existingNotificationIds = new Set(
    (Array.isArray(notifications) ? notifications : [])
      .map(item => item?.id).filter(value => typeof value === 'string' && value),
  );
  const queuedDiscoveryIds = new Set(
    (Array.isArray(pendingWrites) ? pendingWrites : [])
      .filter(item => item?.bucket === 'notifications' && item?.operation === 'create')
      .map(item => item?.payload?.discoveryId)
      .filter(value => typeof value === 'string' && value),
  );
  const queuedNotificationIds = new Set(
    (Array.isArray(pendingWrites) ? pendingWrites : [])
      .filter(item => item?.bucket === 'notifications' && item?.operation === 'create')
      .map(item => item?.itemId)
      .filter(value => typeof value === 'string' && value),
  );
  const candidates = Array.isArray(discoveries) ? discoveries : [];
  // A notification identity attached to different discoveries is ambiguous.
  // Never recover either alert by choosing an arbitrary destination.
  const notificationOwners = new Map();
  for (const item of candidates) {
    if (!stableId(item?.notificationId) || !stableId(item?.id)) continue;
    const owners = notificationOwners.get(item.notificationId) || new Set();
    owners.add(item.id);
    notificationOwners.set(item.notificationId, owners);
  }
  const seen = new Set();
  return candidates
    .filter(item => {
      const discoveryId = item?.id;
      if (item?.priority !== 'HIGH' || item?.notificationSuppressed === true || !stableId(item?.notificationId)
          || !stableId(discoveryId) || notificationOwners.get(item.notificationId)?.size !== 1 || seen.has(discoveryId)
          || notifiedDiscoveryIds.has(discoveryId) || existingNotificationIds.has(item.notificationId)
          || queuedDiscoveryIds.has(discoveryId) || queuedNotificationIds.has(item.notificationId)) return false;
      seen.add(discoveryId);
      return true;
    })
    .map(item => ({
      id: item.notificationId,
      discoveryId: item.id,
      title: item.title,
      description: item.priorityReason || item.description || '',
      priority: item.priority,
      type: item.type,
      sourceUrl: item.sourceUrl,
      read: false,
      createdAt: item.detectedAt || item.createdAt,
    }));
}

// Treat a provider's URL as untrusted input, including entries already saved
// before the validation was added. Use the normalized absolute HTTPS URL only.
export function safeMonitoringSourceUrl(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u001f\u007f\\]/.test(value)) return null;
  const text = value.replace(/^ +| +$/g, '');
  // URL parsing repairs missing slashes and backslashes; do not turn
  // malformed provider input into a different navigable destination.
  if (!/^https:\/\/[^/?#]/i.test(text) || /\s/u.test(text)) return null;
  try {
    const parsed = new URL(text);
    if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

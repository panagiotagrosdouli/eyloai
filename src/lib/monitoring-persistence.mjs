import { selectNewMonitoringDiscoveries } from './monitoring-records.mjs';

function confirmed(row, expected, kind) {
  if (!row || typeof row.id !== 'string' || !row.id || !Object.entries(expected).every(([key, value]) => row[key] === value)) {
    throw new Error(`The database did not confirm the saved ${kind}.`);
  }
  return row;
}

/** Persist a notification change and validate its owner-bound receipt before cache mutation. */
export async function persistNotificationPatch({ notification, patch, update, ownerId, currentOwnerId }) {
  if (!notification || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(notification.id || '')
      || typeof ownerId !== 'string' || !ownerId || currentOwnerId() !== ownerId || typeof update !== 'function') {
    throw new Error('Notification access could not be verified. Reload and try again.');
  }
  const saved = confirmed(await update(notification.id, patch, ownerId), { id: notification.id, ...patch }, 'notification update');
  if (currentOwnerId() !== ownerId) throw new Error('The signed-in account changed before the notification update completed.');
  return saved;
}

/**
 * Persist discoveries before deriving notification links. A retry re-reads
 * saved rows and fills notifications missing after an interrupted request.
 */
export async function persistMonitoringRun({ discoveries, notifications, candidates, existingDiscoveries = [], existingNotifications = [] }) {
  if (!discoveries?.create || !notifications?.create) throw new Error('Monitoring persistence is unavailable.');
  const fresh = selectNewMonitoringDiscoveries(candidates, existingDiscoveries);
  const savedDiscoveries = [];
  for (const item of fresh) {
    const { id: _temporaryId, ...payload } = item;
    savedDiscoveries.push(confirmed(await discoveries.create(payload), {
      externalId: item.externalId,
      source: item.source,
    }, 'discovery'));
  }

  const allDiscoveries = [...savedDiscoveries, ...existingDiscoveries];
  const knownDiscoveryIds = new Set(existingNotifications.map(item => item.discoveryId));
  const missingAlerts = allDiscoveries.filter(item => item.priority === 'HIGH' && item.id && !knownDiscoveryIds.has(item.id));
  const savedNotifications = [];
  for (const item of missingAlerts) {
    const notification = {
      discoveryId: item.id,
      title: item.title,
      description: item.priorityReason,
      priority: item.priority,
      type: item.type,
      sourceUrl: item.sourceUrl,
      read: false,
      createdAt: item.detectedAt,
    };
    savedNotifications.push(confirmed(await notifications.create(notification), {
      discoveryId: item.id,
      title: item.title,
    }, 'notification'));
  }

  return { discoveries: savedDiscoveries, notifications: savedNotifications };
}

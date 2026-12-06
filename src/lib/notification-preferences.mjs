export {
  DEFAULT_MONITORING_NOTIFICATION_PREFERENCES,
  MONITORING_NOTIFICATION_TYPES,
  isMonitoringAlertEnabled,
  normalizeMonitoringNotificationPreferences,
} from '../../supabase/functions/_shared/notification-preferences.mjs';

import { normalizeMonitoringNotificationPreferences } from '../../supabase/functions/_shared/notification-preferences.mjs';

const PENDING_KEY = 'eylo_notification_preferences_pending_v1';

export function readPendingMonitoringNotificationPreferences(storage, userId) {
  if (!storage || typeof userId !== 'string' || !userId) return null;
  try {
    const pending = JSON.parse(storage.getItem(PENDING_KEY) || '{}');
    return pending[userId] ? normalizeMonitoringNotificationPreferences(pending[userId]) : null;
  } catch {
    return null;
  }
}

export function savePendingMonitoringNotificationPreferences(storage, userId, preferences) {
  if (!storage || typeof userId !== 'string' || !userId) return false;
  try {
    const pending = JSON.parse(storage.getItem(PENDING_KEY) || '{}');
    pending[userId] = normalizeMonitoringNotificationPreferences(preferences);
    storage.setItem(PENDING_KEY, JSON.stringify(pending));
    return true;
  } catch {
    return false;
  }
}

export function clearPendingMonitoringNotificationPreferences(storage, userId, savedPreferences) {
  if (!storage || typeof userId !== 'string' || !userId) return false;
  try {
    const pending = JSON.parse(storage.getItem(PENDING_KEY) || '{}');
    const current = pending[userId];
    if (!current || JSON.stringify(normalizeMonitoringNotificationPreferences(current))
        !== JSON.stringify(normalizeMonitoringNotificationPreferences(savedPreferences))) return false;
    delete pending[userId];
    storage.setItem(PENDING_KEY, JSON.stringify(pending));
    return true;
  } catch {
    return false;
  }
}

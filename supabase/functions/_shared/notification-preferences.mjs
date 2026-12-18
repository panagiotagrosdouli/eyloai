export const MONITORING_NOTIFICATION_TYPES = Object.freeze([
  { id: 'paper', label: 'Papers' },
  { id: 'researcher', label: 'Researchers' },
  { id: 'institution', label: 'Institutions' },
  { id: 'opportunity', label: 'Funding' },
]);

export const DEFAULT_MONITORING_NOTIFICATION_PREFERENCES = Object.freeze(
  Object.fromEntries(MONITORING_NOTIFICATION_TYPES.map(({ id }) => [id, true])),
);

export function normalizeMonitoringNotificationPreferences(value) {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return Object.fromEntries(MONITORING_NOTIFICATION_TYPES.map(({ id }) => [
    id,
    typeof raw[id] === 'boolean' ? raw[id] : DEFAULT_MONITORING_NOTIFICATION_PREFERENCES[id],
  ]));
}

export function isMonitoringAlertEnabled(preferences, type) {
  if (!Object.hasOwn(DEFAULT_MONITORING_NOTIFICATION_PREFERENCES, type)) return true;
  return normalizeMonitoringNotificationPreferences(preferences)[type];
}

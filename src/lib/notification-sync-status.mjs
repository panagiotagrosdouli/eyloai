export function notificationSyncMessage(status) {
  const pending = Number.isSafeInteger(status?.pending) && status.pending > 0
    ? status.pending
    : 0;

  if (status?.failed === true && pending > 0) {
    return 'Some notification changes are waiting to sync. They are queued on this device; synchronization has not completed.';
  }
  if (status?.failed === true) {
    return 'The latest notification change could not be queued for sync. Local storage may be unavailable; this change is not confirmed saved.';
  }
  if (pending > 0) {
    return 'Saving notification changes…';
  }
  return '';
}

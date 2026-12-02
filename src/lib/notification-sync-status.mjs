export function notificationSyncMessage(status) {
  const pending = Number.isSafeInteger(status?.pending) && status.pending > 0
    ? status.pending
    : 0;

  if (status?.failed === true && pending > 0) {
    return 'Some notification changes are waiting to sync. They remain saved on this device and will retry.';
  }
  if (status?.failed === true) {
    return 'The latest notification change could not be queued for sync. It remains visible on this device.';
  }
  if (pending > 0) {
    return 'Saving notification changes…';
  }
  return '';
}

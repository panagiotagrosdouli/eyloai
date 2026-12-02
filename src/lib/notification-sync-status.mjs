export function notificationSyncMessage(status) {
  if (status?.localStorageAvailable === false || status?.localQueueFailed === true) {
    return 'A notification change could not be confirmed as saved locally. It may be lost; review it before leaving this page.';
  }

  const pending = Number.isSafeInteger(status?.pending) && status.pending > 0
    ? status.pending
    : 0;

  if (status?.remoteFailed === true && pending > 0) {
    return 'Some notification changes remain queued on this device after a failed remote save. Remote persistence is not confirmed.';
  }
  if (pending > 0) {
    return 'Notification changes are queued on this device; remote persistence is not confirmed.';
  }
  return '';
}

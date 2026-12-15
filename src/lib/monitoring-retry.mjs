export function createMonitoringRetryScheduler({ setTimer, clearTimer, flush, isOwner }) {
  const timers = new Map();

  function cancel(ownerId) {
    const timer = timers.get(ownerId);
    if (timer !== undefined) clearTimer(timer);
    timers.delete(ownerId);
  }

  function schedule(ownerId, retryAt, now = Date.now()) {
    cancel(ownerId);
    const timestamp = Number(retryAt);
    if (!ownerId || !Number.isFinite(timestamp) || timestamp <= now) return false;

    const timer = setTimer(async () => {
      timers.delete(ownerId);
      if (!isOwner(ownerId)) return;
      try {
        await flush(ownerId);
      } catch {
        // The owning service reports failures through its persistence status.
      }
    }, timestamp - now);
    timers.set(ownerId, timer);
    return true;
  }

  return { schedule, cancel };
}

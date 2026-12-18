export function createMonitoringRetryScheduler({ setTimer, clearTimer, flush, isOwner }) {
  const timers = new Map();

  function cancel(ownerId) {
    const timer = timers.get(ownerId);
    timers.delete(ownerId);
    if (timer !== undefined) clearTimer(timer.id);
  }

  function schedule(ownerId, retryAt, now = Date.now()) {
    cancel(ownerId);
    const timestamp = Number(retryAt);
    if (!ownerId || !Number.isFinite(timestamp) || timestamp <= 0 || !Number.isFinite(now) || now < 0) return false;

    // A long-running flush can finish after a queued deadline. Keep a bounded
    // asynchronous retry instead of losing the timer or spinning synchronously.
    const delay = timestamp <= now ? 1000 : Math.min(timestamp - now, 2_147_483_647);
    const timer = { id: undefined };
    timer.id = setTimer(async () => {
      if (timers.get(ownerId) !== timer) return;
      timers.delete(ownerId);
      if (!isOwner(ownerId)) return;
      try {
        await flush(ownerId);
      } catch {
        // The owning service reports failures through its persistence status.
      }
    }, delay);
    timers.set(ownerId, timer);
    return true;
  }

  return { schedule, cancel };
}

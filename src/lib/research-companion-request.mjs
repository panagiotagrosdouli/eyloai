// Availability is a deployment hint, not authorization or proof of a live AI call.
// The existing authenticated EYRA client still owns the actual request boundary.
// Stop waiting even when the underlying transport does not honor AbortSignal.
// This does not claim that remote execution has been terminated.
async function waitForCompanionStep(signal, start) {
  signal.throwIfAborted();
  let onAbort;
  try {
    const cancelled = new Promise((_, reject) => {
      onAbort = () => reject(signal.reason);
      signal.addEventListener('abort', onAbort, { once: true });
    });
    return await Promise.race([cancelled, Promise.resolve().then(() => {
      signal.throwIfAborted();
      return start();
    })]);
  } finally {
    if (onAbort) signal.removeEventListener('abort', onAbort);
  }
}

export async function requestResearchCompanion({ ownerId, prompt, signal, checkAvailability, invoke, onAvailable = () => {} }) {
  signal.throwIfAborted();
  if (!ownerId) throw new Error('An authenticated account is required.');
  let capabilities;
  try {
    capabilities = await waitForCompanionStep(signal, checkAvailability);
  } catch {
    signal.throwIfAborted();
    return { status: 'unverified', guide: '' };
  }
  signal.throwIfAborted();
  if (capabilities?.ai !== true) return { status: 'unavailable', guide: '' };
  onAvailable();
  signal.throwIfAborted();
  const result = await waitForCompanionStep(signal, () => invoke({ prompt, signal, expected_user_id: ownerId }));
  signal.throwIfAborted();
  if (typeof result !== 'string' || !result.trim()) throw new Error('EYRA returned an empty research companion guide.');
  return { status: 'ready', guide: result.trim() };
}

// Availability is a deployment hint, not authorization or proof of a live AI call.
// The existing authenticated EYRA client still owns the actual request boundary.
export async function requestResearchCompanion({ ownerId, prompt, signal, checkAvailability, invoke, onAvailable = () => {} }) {
  signal.throwIfAborted();
  if (!ownerId) throw new Error('An authenticated account is required.');
  let capabilities;
  try {
    capabilities = await checkAvailability();
  } catch {
    signal.throwIfAborted();
    return { status: 'unverified', guide: '' };
  }
  signal.throwIfAborted();
  if (capabilities?.ai !== true) return { status: 'unavailable', guide: '' };
  onAvailable();
  signal.throwIfAborted();
  const result = await invoke({ prompt, signal, expected_user_id: ownerId });
  signal.throwIfAborted();
  if (typeof result !== 'string' || !result.trim()) throw new Error('EYRA returned an empty research companion guide.');
  return { status: 'ready', guide: result.trim() };
}

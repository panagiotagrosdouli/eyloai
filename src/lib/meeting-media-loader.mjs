/**
 * Load the optional media SDK only after the server authorizes access to a
 * meeting. Keeping this helper dependency-injectable makes failure and
 * cancellation behavior testable without importing browser media packages.
 */
export async function loadAuthorizedMeetingMedia({
  authorize,
  verifyAccess,
  isActive = () => true,
  loadSdk = () => import('livekit-client'),
  signal,
}) {
  if (typeof authorize !== 'function' || typeof loadSdk !== 'function' || typeof isActive !== 'function'
    || (verifyAccess !== undefined && typeof verifyAccess !== 'function')) {
    throw new TypeError('Meeting media loading requires authorization, SDK loader, and activity checks.');
  }
  const isCurrent = () => isActive() && !signal?.aborted;

  const authorization = await authorize();
  if (!isCurrent()) return { status: 'cancelled' };

  const sdk = await loadSdk();
  if (!isCurrent()) return { status: 'cancelled' };
  if (!sdk || typeof sdk.Room !== 'function' || !sdk.RoomEvent || !sdk.Track?.Source) {
    throw new Error('Meeting media support is unavailable.');
  }
  if (verifyAccess) await verifyAccess(authorization);
  if (!isCurrent()) return { status: 'cancelled' };

  return { status: 'ready', authorization, sdk };
}

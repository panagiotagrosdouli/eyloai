/**
 * Load the optional media SDK only after the server authorizes access to a
 * meeting. Keeping this helper dependency-injectable makes failure and
 * cancellation behavior testable without importing browser media packages.
 */
export async function loadAuthorizedMeetingMedia({ authorize, isActive = () => true, loadSdk = () => import('livekit-client') }) {
  if (typeof authorize !== 'function' || typeof loadSdk !== 'function' || typeof isActive !== 'function') {
    throw new TypeError('Meeting media loading requires authorization, SDK loader, and activity checks.');
  }

  const access = await authorize();
  if (!isActive()) return { status: 'cancelled' };

  const sdk = await loadSdk();
  if (!isActive()) return { status: 'cancelled' };
  if (!sdk || typeof sdk.Room !== 'function' || !sdk.RoomEvent || !sdk.Track?.Source) {
    throw new Error('Meeting media support is unavailable.');
  }

  return { status: 'ready', access, sdk };
}

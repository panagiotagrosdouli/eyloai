/**
 * Coalesce only simultaneous validation requests for the exact same access token.
 * Do not cache successful verification: later requests must still revalidate.
 * Tokens are kept only as in-memory keys until each request settles.
 */
const inFlight = new Map();

export function matchesVerifiedSession(session, verified, expectedOwner) {
  const owner = session?.user?.id;
  return typeof owner === 'string' && owner.length > 0 && owner.trim() === owner
    && verified?.id === owner && (expectedOwner === undefined || expectedOwner === owner);
}

export function isRecoveryDestination(destination, origin, base) {
  try {
    const url = new URL(destination);
    const target = new URL(base + 'reset-password', origin);
    const from = url.searchParams.get('from');
    if (from !== null && (!from.startsWith('/') || from.startsWith('//') || from.includes('\\')
      || /[\u0000-\u001f\u007f]/.test(from) || new URL(from, origin).origin !== origin)) return false;
    return url.origin === origin && url.pathname === target.pathname
      && !url.username && !url.password && !url.hash
      && url.searchParams.getAll('from').length <= 1
      && [...url.searchParams.keys()].every(key => key === 'from');
  } catch {
    return false;
  }
}

export function verifyUserOnce(accessToken, verify) {
  if (typeof accessToken !== 'string' || !accessToken) {
    return Promise.reject(new Error('An access token is required for verification.'));
  }
  const previous = inFlight.get(accessToken);
  if (previous) return previous;

  const request = Promise.resolve().then(() => verify(accessToken));
  inFlight.set(accessToken, request);
  const clear = () => {
    if (inFlight.get(accessToken) === request) inFlight.delete(accessToken);
  };
  request.then(clear, clear);
  return request;
}

/** A successful password sign-in must include a usable token and matching user ID. */
export function hasAuthenticatedSignIn(data) {
  const token = data?.session?.access_token;
  const id = data?.user?.id;
  return Boolean(typeof token === 'string' && token.trim() && typeof id === 'string' && id.trim()
    && data.session.user?.id === id);
}

export function hasRegistrationReceipt(data) {
  if (typeof data?.user?.id !== 'string' || !data.user.id.trim()) return false;
  // Email confirmation flows intentionally return a null session.
  return data.session === null || hasAuthenticatedSignIn(data);
}

// EYLO is served from two origins that share one account database. Browsers keep
// passwords and sessions per origin, so signing in starts on the primary host.
const SECONDARY_HOST = 'panagiotagrosdouli.github.io';
const PRIMARY_ORIGIN = 'https://eyloai.vercel.app';

// Not /auth/callback or /reset-password: links already sent by email carry
// credentials for the origin that requested them.
const ENTRY_PATHS = new Set(['/login', '/register', '/forgot-password']);

/** The same page on the primary host, or null when this page should stay here. */
export function primaryHostAuthUrl(hostname, pathname, search = '') {
  const path = String(pathname || '').replace(/\/+$/, '');
  if (hostname !== SECONDARY_HOST || !ENTRY_PATHS.has(path)) return null;
  const target = new URL(path, PRIMARY_ORIGIN);
  // Only the return path is meant to cross origins.
  const from = new URLSearchParams(search).get('from');
  if (from) target.searchParams.set('from', from);
  return target.toString();
}

import { stripAppBase } from './routePaths.js';

// EYLO uses Supabase implicit email links. A normal login or a previous
// browser session must never be treated as a password recovery grant.
export function isRecoveryLink(location, base) {
  if (!location || stripAppBase(location.pathname, base).replace(/\/$/, '') !== '/reset-password') return false;
  const query = new URLSearchParams(location.search);
  const fragment = new URLSearchParams((location.hash || '').slice(1));
  return ['type', 'access_token', 'refresh_token'].every(key =>
    !query.has(key) && fragment.getAll(key).length === 1 && fragment.get(key).trim())
    && fragment.get('type') === 'recovery';
}

export function recoveryOptions(fetch) {
  return {
    global: { fetch },
    auth: {
      storageKey: 'eylo-ephemeral-password-recovery',
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: true,
    },
  };
}

export async function recoveryOwner(client) {
  if (!client) return null;
  const { data, error } = await client.auth.getSession();
  const session = data?.session;
  const id = session?.user?.id;
  const token = session?.access_token;
  if (error || typeof id !== 'string' || !id.trim() || id.trim() !== id
    || typeof token !== 'string' || !token.trim()) return null;
  const verified = await client.auth.getUser(token);
  return !verified.error && verified.data?.user?.id === id ? id : null;
}

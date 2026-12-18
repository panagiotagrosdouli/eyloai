import { readSupabaseApiConfig } from './supabase-config.mjs';
import { isBillingTestEnabled } from './billing-activation.mjs';

/** Owner identity and private entitlement lookup. Never trust browser-supplied user IDs. */
export function supabaseServerKey() {
  return process.env.SUPABASE_SECRET_KEY
    || process.env.SUPABASE_SERVICE_ROLE_KEY;
}

export function serverHeaders(key) {
  const headers = {
    apikey: key,
    accept: 'application/json',
    'content-type': 'application/json',
  };
  if (!key.startsWith('sb_')) headers.authorization = `Bearer ${key}`;
  return headers;
}

export function billingActive() {
  return isBillingTestEnabled();
}

export async function authenticate(authorization) {
  const bearer = Array.isArray(authorization) ? authorization[0] : authorization;
  if (typeof bearer !== 'string' || !/^Bearer \S+$/.test(bearer)) {
    console.warn('EYRA auth rejected', { reason: 'missing_bearer' });
    return null;
  }

  const config = readSupabaseApiConfig();
  if (!config.hasPublicConfig) {
    console.error('EYRA auth rejected', { reason: 'missing_supabase_public_key' });
    return null;
  }
  const { publicKey, url: supabaseUrl } = config;

  const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { authorization: bearer, apikey: publicKey },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  if (!authResponse.ok) {
    console.warn('EYRA auth rejected', { reason: 'supabase_user_rejected', status: authResponse.status });
    if (authResponse.status === 401 || authResponse.status === 403) return null;
    throw new Error('Authentication service unavailable.');
  }
  const user = await authResponse.json();
  if (Array.isArray(user) || typeof user?.id !== 'string' || !user.id.trim()) throw new Error('Invalid authentication response.');

  let entitlement = {};
  const serverKey = supabaseServerKey();
  if (billingActive()) {
    const entitlementResponse = await fetch(
      `${supabaseUrl}/rest/v1/billing_entitlements?user_id=eq.${encodeURIComponent(user.id)}&select=*&limit=2`,
      { headers: serverHeaders(serverKey), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15_000) },
    );
    if (!entitlementResponse.ok) {
      throw new Error('Could not load EYRA billing entitlement.');
    }
    const rows = await entitlementResponse.json();
    // Server credentials can bypass RLS. Revalidate the returned owner before
    // using any paid capability, and reject ambiguous receipts.
    if (!Array.isArray(rows) || rows.length > 1 || (rows.length === 1 && rows[0]?.user_id !== user.id)) {
      throw new Error('Billing entitlement ownership could not be verified.');
    }
    entitlement = rows[0] || {};
  }

  return { user, entitlement, serverKey, supabaseUrl, bearer, publicKey };
}


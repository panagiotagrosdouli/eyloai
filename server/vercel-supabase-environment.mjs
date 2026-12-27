import { validStagingPublicKey } from '../scripts/verify-staging-config.mjs';
import { privateCredentialFindings } from './public-env.mjs';

const PRODUCTION_SUPABASE_URL = 'https://kbzjngpzxpniaumlupaa.supabase.co';
const REF_PATTERN = /^[a-z]{20}$/;
const FORBIDDEN_STAGING_REFS = new Set([
  'kbzjngpzxpniaumlupaa', // production EYLO
  'umzrggayitzfgrrofjnw', // legacy project
  'eqgukmgmmbpxjstleipe', // unrelated inactive project named job
]);

function normalizedUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/i.test(url.hostname)
      || url.username || url.password || url.port || !['', '/'].includes(url.pathname)
      || url.search || url.hash) return '';
    return `https://${url.hostname.toLowerCase()}`;
  } catch {
    return '';
  }
}

/** Validate deployment identity without returning or logging credential values. */
export function inspectVercelSupabaseEnvironment(env = process.env) {
  const target = String(env.VERCEL_ENV || 'local').toLowerCase();
  if (!['preview', 'production'].includes(target)) {
    return { safe: true, target, reason: 'LOCAL_BUILD', missing: [], invalid: [] };
  }

  const missing = [];
  const invalid = [];
  const browserUrl = normalizedUrl(env.VITE_SUPABASE_URL);
  const serverUrl = normalizedUrl(env.SUPABASE_URL);
  const browserKey = String(env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
  const serverKey = String(env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!env.VITE_SUPABASE_URL) missing.push('VITE_SUPABASE_URL');
  if (!browserKey) missing.push('VITE_SUPABASE_ANON_KEY or VITE_SUPABASE_PUBLISHABLE_KEY');
  if (!env.SUPABASE_URL) missing.push('SUPABASE_URL');
  if (!serverKey) missing.push('SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY');
  if (!browserUrl) invalid.push('VITE_SUPABASE_URL');
  if (!serverUrl) invalid.push('SUPABASE_URL');
  if (browserKey && privateCredentialFindings(browserKey).length) invalid.push('VITE_SUPABASE_ANON_KEY or VITE_SUPABASE_PUBLISHABLE_KEY');

  if (target === 'production') {
    if (browserUrl && browserUrl !== PRODUCTION_SUPABASE_URL) invalid.push('VITE_SUPABASE_URL');
    if (serverUrl && serverUrl !== PRODUCTION_SUPABASE_URL) invalid.push('SUPABASE_URL');
  } else {
    const stagingRef = String(env.EYLO_STAGING_SUPABASE_REF || '').trim();
    const confirmedRef = String(env.EYLO_STAGING_CONFIRMED_REF || '').trim();
    const expectedUrl = REF_PATTERN.test(stagingRef) && !FORBIDDEN_STAGING_REFS.has(stagingRef)
      ? `https://${stagingRef}.supabase.co`
      : '';
    if (env.VITE_SUPABASE_USE_PROXY === 'true') invalid.push('VITE_SUPABASE_USE_PROXY');
    if (browserKey && !validStagingPublicKey(browserKey, stagingRef)) invalid.push('VITE_SUPABASE_ANON_KEY or VITE_SUPABASE_PUBLISHABLE_KEY');
    if (env.EYLO_ENVIRONMENT !== 'staging') invalid.push('EYLO_ENVIRONMENT');
    if (!expectedUrl) invalid.push('EYLO_STAGING_SUPABASE_REF');
    if (!confirmedRef || confirmedRef !== stagingRef) invalid.push('EYLO_STAGING_CONFIRMED_REF');
    if (browserUrl && (!expectedUrl || browserUrl !== expectedUrl || browserUrl === PRODUCTION_SUPABASE_URL)) {
      invalid.push('VITE_SUPABASE_URL');
    }
    if (serverUrl && (!expectedUrl || serverUrl !== expectedUrl || serverUrl === PRODUCTION_SUPABASE_URL)) {
      invalid.push('SUPABASE_URL');
    }
  }

  const uniqueMissing = [...new Set(missing)];
  const uniqueInvalid = [...new Set(invalid)];
  return {
    safe: uniqueMissing.length === 0 && uniqueInvalid.length === 0,
    target,
    reason: uniqueMissing.length || uniqueInvalid.length ? 'SUPABASE_DEPLOYMENT_IDENTITY_INVALID' : 'SUPABASE_DEPLOYMENT_IDENTITY_VERIFIED',
    missing: uniqueMissing,
    invalid: uniqueInvalid,
  };
}

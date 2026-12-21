import { pathToFileURL } from 'node:url';

// Read-only connector inventory, 2026-11-27: production EYLO, legacy forbidden ref, and inactive unrelated job project.
const FORBIDDEN = new Set(['kbzjngpzxpniaumlupaa', 'umzrggayitzfgrrofjnw', 'eqgukmgmmbpxjstleipe']);
export function validStagingPublicKey(publicKey, ref) {
  // This checks format and legacy claims, not signatures or key ownership.
  // Opaque publishable keys cannot be bound to a project offline.
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publicKey)) {
    const segments = publicKey.split('.');
    try {
      if (segments.length !== 3 || segments.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) throw new Error('Invalid JWT shape');
      const header = JSON.parse(Buffer.from(segments[0], 'base64url').toString('utf8'));
      const claims = JSON.parse(Buffer.from(segments[1], 'base64url').toString('utf8'));
      if (typeof header?.alg !== 'string' || !header.alg.trim() || header.alg.toLowerCase() === 'none'
        || claims?.role !== 'anon' || claims?.ref !== ref) throw new Error('Invalid public-key claims');
    } catch { return false; }
  }
  return true;
}

export function verifyStagingConfig(env) {
  const ref = String(env.EYLO_STAGING_SUPABASE_REF || '').trim();
  const errors = [];
  if (!/^[a-z]{20}$/.test(ref) || FORBIDDEN.has(ref)) errors.push('Use a separate authorized staging Supabase ref, never live EYLO or the unrelated connected project.');
  if (env.EYLO_STAGING_CONFIRMED_REF !== ref) errors.push('Owner-confirmed staging ref must exactly match EYLO_STAGING_SUPABASE_REF.');
  if (env.VITE_SUPABASE_URL !== `https://${ref}.supabase.co`) errors.push('VITE_SUPABASE_URL must exactly identify the confirmed staging project.');
  if (env.EYLO_ENVIRONMENT !== 'staging' || env.VERCEL_ENV === 'production') errors.push('This configuration is for staging/Preview only.');
  if (env.VITE_SUPABASE_USE_PROXY === 'true') errors.push('Staging must use its own Supabase URL directly. Disable the legacy production proxy.');
  const publicKey = String(env.VITE_SUPABASE_ANON_KEY || '');
  if (!validStagingPublicKey(publicKey, ref)) errors.push('Use a valid publishable key or legacy anon JWT for the exact staging project; server and unrelated keys are forbidden.');
  return { ok: errors.length === 0, errors, projectRef: ref };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = verifyStagingConfig(process.env);
  if (!result.ok) { result.errors.forEach(error => console.error(error)); process.exitCode = 1; }
  else console.log(`Staging target preflight passed for ${result.projectRef}. This does not verify hosted access or authorize migrations.`);
}

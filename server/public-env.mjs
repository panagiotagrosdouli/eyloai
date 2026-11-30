/** Return browser-prefixed variables that would expose server credentials. */
export function unsafePublicEnvironmentVariables(env = process.env) {
  const unsafe = Object.keys(env).filter(key =>
    key.startsWith('VITE_') && String(env[key] || '').trim() &&
    (/SECRET|SERVICE_ROLE|OPENAI_API_KEY|RESEND_API_KEY|LIVEKIT_API_KEY|CRON_SECRET/i.test(key)
      || String(env[key]).trim().startsWith('sb_secret_'))
  );

  const publicKey = String(env.VITE_SUPABASE_ANON_KEY || '').trim();
  const parts = publicKey.split('.');
  if (parts.length === 3) {
    try {
      const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
      if (claims.role === 'service_role' && !unsafe.includes('VITE_SUPABASE_ANON_KEY')) {
        unsafe.push('VITE_SUPABASE_ANON_KEY');
      }
    } catch {
      // Opaque keys remain supported; malformed values are handled by Supabase.
    }
  }

  return unsafe.sort();
}

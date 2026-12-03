// Keep preview tenant identity explicit; never infer it from a production env file.
export const PRODUCTION_SUPABASE_URL = 'https://kbzjngpzxpniaumlupaa.supabase.co';

export function isPreviewSupabaseTarget(url, stagingRef) {
  const ref = String(stagingRef || '').trim();
  return /^[a-z0-9]{20}$/.test(ref)
    && String(url || '').trim().replace(/\/$/, '') === `https://${ref}.supabase.co`
    && `https://${ref}.supabase.co` !== PRODUCTION_SUPABASE_URL;
}

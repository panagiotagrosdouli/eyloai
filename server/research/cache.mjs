// @ts-nocheck
function config() {
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
  const key = String(process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  return { url, key };
}

function headers(accessToken) {
  const { key } = config();
  return { apikey: key, authorization: 'Bearer ' + accessToken, accept: 'application/json', 'content-type': 'application/json' };
}

export async function authenticateBearer(accessToken, { fetcher = globalThis.fetch } = {}) {
  const { url, key } = config();
  if (!url || !key) throw Object.assign(new Error('Supabase server configuration is unavailable.'), { code: 'SUPABASE_NOT_CONFIGURED' });
  const response = await fetcher(url + '/auth/v1/user', { headers: { apikey: key, authorization: 'Bearer ' + accessToken } });
  if (!response.ok) throw Object.assign(new Error('Authentication required.'), { code: 'AUTH_REQUIRED', status: response.status });
  const user = await response.json();
  if (!user?.id) throw Object.assign(new Error('Authentication required.'), { code: 'AUTH_REQUIRED', status: 401 });
  return user;
}

export async function readCachedRun(query, accessToken, { fetcher = globalThis.fetch } = {}) {
  const { url } = config();
  if (!url) return { value: null, warning: null };
  const params = new URLSearchParams({
    query: 'eq.' + query,
    created_at: 'gte.' + new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    select: 'result,created_at',
    order: 'created_at.desc',
    limit: '1',
  });
  try {
    const response = await fetcher(url + '/rest/v1/research_runs?' + params, { headers: headers(accessToken) });
    if (response.status === 404 || response.status === 406) return { value: null, warning: { provider: 'supabase', code: 'CACHE_UNAVAILABLE', message: 'Research cache table is not available yet.' } };
    if (!response.ok) return { value: null, warning: { provider: 'supabase', code: 'CACHE_READ_FAILED', message: 'Research cache could not be read.' } };
    const rows = await response.json();
    return { value: rows?.[0]?.result || null, warning: null };
  } catch {
    return { value: null, warning: { provider: 'supabase', code: 'CACHE_READ_FAILED', message: 'Research cache could not be read.' } };
  }
}

export async function writeRun(query, userId, result, accessToken, { fetcher = globalThis.fetch } = {}) {
  const { url } = config();
  if (!url) return { ok: false, warning: { provider: 'supabase', code: 'CACHE_UNAVAILABLE', message: 'Research cache was not written because Supabase is not configured.' } };
  try {
    const response = await fetcher(url + '/rest/v1/research_runs', {
      method: 'POST',
      headers: { ...headers(accessToken), Prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: userId, query, result }),
    });
    if (!response.ok) return { ok: false, warning: { provider: 'supabase', code: 'CACHE_WRITE_FAILED', message: 'Research cache could not be written.' } };
    return { ok: true, warning: null };
  } catch {
    return { ok: false, warning: { provider: 'supabase', code: 'CACHE_WRITE_FAILED', message: 'Research cache could not be written.' } };
  }
}

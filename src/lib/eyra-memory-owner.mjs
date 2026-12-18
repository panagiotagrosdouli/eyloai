import { MEMORY_CATEGORIES, MEMORY_LIST_LIMIT, verifyMemoryView, verifyMemoryConsent } from './eyra-memory-view.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isId = value => typeof value === 'string' && UUID.test(value);
const fields = 'id,user_id,category,content,provenance,created_date,expires_at';
const uncertain = () => new Error('Memory operation could not be confirmed. Reload before retrying.');

/** Use only the initiating owner's verified bearer token via the request adapter. */
export function createEyraMemoryForOwner({ ownerId, config, request, readJson, signal }) {
  if (!isId(ownerId) || !config?.ok || !config.values?.VITE_SUPABASE_URL || !config.values?.VITE_SUPABASE_ANON_KEY) throw uncertain();
  const origin = config.values.VITE_SUPABASE_URL.replace(/\/$/, '');
  const ownerFilter = { user_id: 'eq.' + ownerId };
  async function send(path, query, method = 'GET', body) {
    signal?.throwIfAborted();
    const headers = { apikey: config.values.VITE_SUPABASE_ANON_KEY, accept: 'application/json' };
    if (method !== 'GET') headers.prefer = 'return=representation';
    if (body !== undefined) headers['content-type'] = 'application/json';
    let response, data;
    try {
      response = await request(origin + '/rest/v1/' + path + '?' + new URLSearchParams(query), {
        method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal, cache: 'no-store', redirect: 'error',
      }, ownerId);
      data = await readJson(response);
      signal?.throwIfAborted();
    } catch (error) {
      signal?.throwIfAborted();
      if (error?.code === 'SESSION_CHANGED') throw Object.assign(uncertain(), { code: 'SESSION_CHANGED' });
      throw uncertain();
    }
    if (!response.ok) {
      const code = ['PGRST202', 'PGRST205', '42P01', '42883'].includes(data?.code) ? data.code : 'MEMORY_UNCONFIRMED';
      throw Object.assign(uncertain(), { code });
    }
    return data;
  }
  return {
    async read() {
      const preference = await send('eyra_memory_preferences', { ...ownerFilter, select: 'user_id,long_term_memory_enabled', limit: '2' });
      if (!Array.isArray(preference) || preference.length > 1 || (preference.length === 1 && !preference[0])) throw uncertain();
      const saved = await send('eyra_memories', { ...ownerFilter, select: fields, order: 'updated_date.desc,id.desc', limit: String(MEMORY_LIST_LIMIT) });
      return verifyMemoryView(preference[0] ?? null, saved, ownerId);
    },
    async consent(enabled) {
      if (typeof enabled !== 'boolean') throw uncertain();
      const data = await send('rpc/set_eyra_memory_consent', {}, 'POST', { p_enabled: enabled });
      return verifyMemoryConsent(data, ownerId, enabled);
    },
    async save({ id = null, category, content }) {
      if ((id !== null && !isId(id)) || !MEMORY_CATEGORIES.includes(category)
        || typeof content !== 'string' || !content.trim() || Array.from(content).length > 2000) throw uncertain();
      const data = id === null
        ? await send('eyra_memories', { select: fields }, 'POST', { user_id: ownerId, category, content })
        : await send('eyra_memories', { ...ownerFilter, id: 'eq.' + id, select: fields }, 'PATCH', { category, content });
      if (!Array.isArray(data) || data.length !== 1) throw uncertain();
      const row = verifyMemoryView(null, data, ownerId).rows[0];
      if ((id !== null && row.id !== id) || row.category !== category || row.content !== content) throw uncertain();
      return row;
    },
    async remove(id) {
      if (!isId(id)) throw uncertain();
      const data = await send('eyra_memories', { ...ownerFilter, id: 'eq.' + id, select: 'id,user_id' }, 'DELETE');
      if (!Array.isArray(data) || data.length !== 1 || data[0]?.id !== id || data[0].user_id !== ownerId) throw uncertain();
    },
  };
}

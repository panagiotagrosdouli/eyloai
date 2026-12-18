import { safeEyraCloudHistoryError } from './eyra-cloud-history.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isId = value => typeof value === 'string' && UUID.test(value);
const canonicalId = value => { if (!isId(value)) throw invalid(); return value.toLowerCase(); };
const isVersion = value => Number.isSafeInteger(value) && value >= 1;
const fields = 'id,user_id,title,version,updated_date';
const invalid = () => new Error('Saved conversation data could not be verified. Reload before retrying.');

function thread(row, owner, id) {
  if (!isId(row?.id) || (id && row.id !== id) || row.user_id !== owner
    || !isVersion(row.version) || typeof row.title !== 'string' || !row.title.trim()
    || row.title.length > 180 || typeof row.updated_date !== 'string' || !Number.isFinite(Date.parse(row.updated_date))) throw invalid();
  return { id: row.id, title: row.title, version: row.version, updated_date: row.updated_date };
}

/** Fixed REST endpoints; the adapter pins a verified bearer token to ownerId. */
export function createEyraHistoryForOwner({ ownerId, config, request, readJson, signal, restoreMessages }) {
  if (!isId(ownerId)) throw new Error('Sign in before accessing saved conversations.');
  if (!config?.ok || !config.values?.VITE_SUPABASE_URL || !config.values?.VITE_SUPABASE_ANON_KEY) throw new Error('Cloud history is not configured.');
  const origin = config.values.VITE_SUPABASE_URL.replace(/\/$/, '');
  const ownerFilter = { user_id: 'eq.' + ownerId };
  async function send(table, query, method = 'GET', body) {
    signal?.throwIfAborted();
    const headers = { apikey: config.values.VITE_SUPABASE_ANON_KEY, accept: 'application/json' };
    if (method !== 'GET') headers.prefer = 'return=representation';
    if (body) headers['content-type'] = 'application/json';
    let response, data;
    try {
      response = await request(origin + '/rest/v1/' + table + '?' + new URLSearchParams({ ...ownerFilter, ...query }), {
        method, headers, ...(body ? { body: JSON.stringify(body) } : {}), signal, cache: 'no-store', redirect: 'error',
      }, ownerId);
      data = await readJson(response);
      signal?.throwIfAborted();
    } catch (error) {
      if (error?.code === 'SESSION_CHANGED') throw new Error('Your account changed. Reload saved conversations.');
      signal?.throwIfAborted();
      throw new Error('Saved conversation request was not confirmed. Reload before retrying.');
    }
    if (!response.ok) throw safeEyraCloudHistoryError(data, 'Saved conversation request was not confirmed. Reload before retrying.');
    if (!Array.isArray(data)) throw invalid();
    return data;
  }
  function identity(id, version) {
    if (!isId(id) || (version !== undefined && !isVersion(version))) throw invalid();
    return { id: 'eq.' + id, ...(version !== undefined ? { version: 'eq.' + version } : {}) };
  }
  return {
    async list() {
      const rows = await send('eyra_conversations', { select: fields, order: 'updated_date.desc,id.desc', limit: '20' });
      if (rows.length > 20 || new Set(rows.map(row => canonicalId(row?.id))).size !== rows.length) throw invalid();
      return rows.map(row => thread(row, ownerId));
    },
    async load(id) {
      id = canonicalId(id);
      const filter = identity(id);
      const rows = await send('eyra_conversations', { ...filter, select: fields, limit: '2' });
      if (rows.length !== 1) throw invalid();
      const saved = thread(rows[0], ownerId, id);
      const messages = await send('eyra_messages', { conversation_id: 'eq.' + id, select: 'user_id,conversation_id,sequence_number,role,content,sources,created_date', order: 'sequence_number.desc', limit: '30' });
      if (messages.length > 30 || messages.some((row, i) => row?.user_id !== ownerId || row.conversation_id !== id
        || !isVersion(row.sequence_number) || (i > 0 && messages[i-1].sequence_number <= row.sequence_number))) throw invalid();
      signal?.throwIfAborted();
      return { ...saved, messages: restoreMessages(messages.slice().reverse()) };
    },
    async rename(id, version, title) {
      id = canonicalId(id);
      const filter = identity(id, version);
      if (!isVersion(version) || version >= Number.MAX_SAFE_INTEGER || typeof title !== 'string' || !title.trim() || title.length > 180) throw invalid();
      const rows = await send('eyra_conversations', { ...filter, select: fields }, 'PATCH', { title });
      if (rows.length !== 1) throw invalid();
      const saved = thread(rows[0], ownerId, id);
      if (saved.title !== title || saved.version !== version + 1) throw invalid();
      return saved;
    },
    async remove(id, version) {
      id = canonicalId(id);
      const filter = identity(id, version);
      if (!isVersion(version)) throw invalid();
      const rows = await send('eyra_conversations', { ...filter, select: 'id,user_id,version' }, 'DELETE');
      if (rows.length !== 1 || rows[0]?.id !== id || rows[0].user_id !== ownerId || rows[0].version !== version) throw invalid();
    },
  };
}

/**
 * EYRA conversation persistence is an optional, staged-only contract.
 * Missing schema can degrade the Memory source list; authorization, network,
 * quota and malformed-response failures must never become silent empty results.
 */
const MISSING_RELATION_CODES = new Set(['PGRST205', '42P01']);

export function readOptionalEyraMessages(result, ownerId) {
  if (result?.error) {
    if (MISSING_RELATION_CODES.has(result.error.code)) {
      return { records: [], historyAvailable: false };
    }
    throw result.error;
  }
  if (!Array.isArray(result?.data)) {
    throw new Error('EYRA message service returned an invalid response.');
  }
  if (!ownerId || result.data.some(row => row?.user_id !== ownerId)) {
    throw new Error('Source ownership mismatch.');
  }
  return { records: result.data, historyAvailable: true };
}

export async function loadCanonicalMemorySources({ entities, supabase, ownerId, isCurrentOwner = _ownerId => true, pageSize = 200, maxBytes = 20 * 1024 * 1024 }) {
  if (!entities?.Note?.listPage || !entities?.Project?.listPage || !supabase?.from || !ownerId
    || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 200
    || !Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new Error('Memory sources are not available for this workspace.');
  }
  let bytes = 0;
  const seen = new Set();
  const addPage = rows => {
    for (const row of rows) {
      const key = `${row?.kind || 'source'}/${row?.id || ''}`;
      if (row?.id && seen.has(key)) throw new Error('Memory sources changed while they were being read. Reload and retry.');
      if (row?.id) seen.add(key);
    }
    bytes += new TextEncoder().encode(JSON.stringify(rows)).length;
    if (bytes > maxBytes) throw new Error('Loaded memory sources exceed the 20 MiB reading budget. Use scoped Workspace Search instead.');
  };
  const assertOwner = () => {
    if (!isCurrentOwner(ownerId)) throw Object.assign(new Error('Your account changed. Reload the workspace.'), { code: 'ENTITY_OWNER_CHANGED' });
  };
  const collectEntities = async (entity, sort, kind) => {
    const records = [];
    for (let offset = 0; ; offset += pageSize) {
      assertOwner();
      const page = await entity.listPage(sort, pageSize, offset, ownerId);
      assertOwner();
      if (!Array.isArray(page?.items) || typeof page?.hasMore !== 'boolean') throw new Error('Memory source returned an invalid page.');
      addPage(page.items.map(row => ({ ...row, kind })));
      records.push(...page.items);
      if (!page.hasMore) return records;
    }
  };
  const collectMessages = async () => {
    const records = [];
    for (let offset = 0; ; offset += pageSize) {
      assertOwner();
      const result = await supabase.from('eyra_messages')
        .select('id,user_id,conversation_id,content,created_date')
        .eq('user_id', ownerId)
        .order('created_date', { ascending: false })
        .order('id', { ascending: true })
        .range(offset, offset + pageSize - 1);
      assertOwner();
      const { records: page, historyAvailable } = readOptionalEyraMessages(result, ownerId);
      if (!historyAvailable) return { records: [], historyAvailable: false };
      addPage(page.map(row => ({ ...row, kind: 'EYRA message' })));
      records.push(...page);
      if (page.length < pageSize) return { records, historyAvailable: true };
    }
  };
  const notes = await collectEntities(entities.Note, '-updated_date', 'Note');
  const projects = await collectEntities(entities.Project, '-updated_date', 'Project');
  const messages = await collectMessages();
  assertOwner();
  return { notes, projects, eyraMessages: messages.records, historyAvailable: messages.historyAvailable, bytes };
}

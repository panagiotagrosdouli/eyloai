import { workspaceDataError } from '@/lib/workspace-schema-error.mjs';

const fail = error => {
  if (!error) return;
  if (error.code === '40001') throw Object.assign(new Error('The document changed.'), { code: 'STALE' });
  if (error.code === '42501') throw Object.assign(new Error('You no longer have access to change this.'), { code: 'FORBIDDEN' });
  if (['PGRST205', 'PGRST202', '42P01', '42883'].includes(error.code)) throw Object.assign(new Error('Shared documents are not available yet.'), { code: 'NOT_DEPLOYED' });
  throw workspaceDataError(error);
};
const one = data => Array.isArray(data) ? data[0] : data;

/** Reads rely on row level security; every write goes through a checked function. */
export function createSharedDocuments(client) {
  const call = async (name, args) => { const { data, error } = await client.rpc(name, args); fail(error); return one(data); };
  const rows = async query => { const { data, error } = await query; fail(error); return data || []; };
  return {
    list: () => rows(client.from('shared_documents').select('id,user_id,title,version,updated_by,updated_date').order('updated_date', { ascending: false }).limit(200)),
    async get(id) {
      const [document] = await rows(client.from('shared_documents').select('*').eq('id', id).limit(1));
      if (!document) throw Object.assign(new Error('This document was not found or is not shared with you.'), { code: 'NOT_FOUND' });
      return document;
    },
    async head(id) { const [row] = await rows(client.from('shared_documents').select('version').eq('id', id).limit(1)); return row?.version ?? null; },
    members: id => rows(client.from('shared_document_members').select('*').eq('document_id', id)),
    comments: id => rows(client.from('shared_document_comments').select('*').eq('document_id', id).order('created_date', { ascending: true }).limit(1000)),
    versions: id => rows(client.from('shared_document_versions').select('id,version,user_id,title,created_date').eq('document_id', id).order('version', { ascending: false }).limit(100)),
    async version(id) { const [row] = await rows(client.from('shared_document_versions').select('*').eq('id', id).limit(1)); return row; },
    async people(ownerId) {
      const connections = await rows(client.from('eylo_connections').select('user_id,recipient_id').eq('status', 'accepted'));
      const ids = [...new Set(connections.map(item => item.user_id === ownerId ? item.recipient_id : item.user_id))];
      if (!ids.length) return [];
      // A hidden profile still belongs to an accepted connection.
      const known = new Map((await rows(client.from('eylo_directory').select('user_id,display_name').in('user_id', ids))).map(item => [item.user_id, item.display_name]));
      return ids.map(user_id => ({ user_id, display_name: known.get(user_id) || user_id.slice(0, 8) }));
    },
    async names(ids) { return ids.length ? rows(client.from('eylo_directory').select('user_id,display_name').in('user_id', ids)) : []; },
    create: (title, body, references) => call('create_shared_document', { p_title: title, p_body: body, p_references: references }),
    save: (id, version, title, body, references) => call('save_shared_document', { p_document_id: id, p_expected_version: version, p_title: title, p_body: body, p_references: references }),
    share: (id, userId, role) => call('share_document', { p_document_id: id, p_user_id: userId, p_role: role }),
    comment: (id, body, quote, parentId) => call('add_shared_document_comment', { p_document_id: id, p_body: body, p_quote: quote || '', p_parent_id: parentId || null }),
    resolve: (id, resolved) => call('resolve_shared_document_comment', { p_comment_id: id, p_resolved: resolved }),
    async removeMember(id) { fail((await client.from('shared_document_members').delete().eq('id', id)).error); },
    async removeComment(id) { fail((await client.from('shared_document_comments').delete().eq('id', id)).error); },
    async remove(id) { fail((await client.from('shared_documents').delete().eq('id', id)).error); },
    /** Live changes, with polling as the floor when Realtime is unavailable. */
    watch(id, onChange) {
      let channel;
      try {
        channel = client.channel(`shared-document:${id}`)
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'shared_documents', filter: `id=eq.${id}` }, () => onChange())
          .on('postgres_changes', { event: '*', schema: 'public', table: 'shared_document_comments', filter: `document_id=eq.${id}` }, () => onChange())
          .subscribe();
      } catch { /* Polling still runs. */ }
      const timer = setInterval(() => { if (document.visibilityState === 'visible') onChange(); }, 5000);
      return () => { clearInterval(timer); if (channel) void client.removeChannel(channel); };
    },
  };
}

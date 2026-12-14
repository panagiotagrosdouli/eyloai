import { environment } from '@/lib/config/env';
import { sessionRequest, readProtectedJson } from './auth/sessionRequest.mjs';
import { saveEyraSnapshotForOwner } from './eyra-snapshot-owner.mjs';
import { getUsableSession, invalidateAuthentication, requireSupabase } from '@/lib/supabaseClient';
import { restoreEyraConversationMessages } from './eyra-cloud-history-restore.mjs';
import { snapshotPayload } from './eyra-snapshot.mjs';
import { safeEyraCloudHistoryError } from './eyra-cloud-history.mjs';

async function authenticatedClient(expectedOwnerId = null) {
  const session = await getUsableSession({ required: true, validate: true });
  if (expectedOwnerId && session.user.id !== expectedOwnerId) throw new Error('Your account changed. Reload saved conversations.');
  return { client: requireSupabase(), owner: session.user.id };
}
export async function listEyraConversations(expectedOwnerId = null) {
  const { client, owner } = await authenticatedClient(expectedOwnerId);
  const { data, error } = await client.from('eyra_conversations').select('id,title,version,updated_date').eq('user_id', owner).order('updated_date', { ascending: false }).order('id', { ascending: false }).limit(20).abortSignal(AbortSignal.timeout(15000));
  if (error) throw safeEyraCloudHistoryError(error, 'Saved conversations could not be checked right now. Export this tab to keep a local copy.');
  return data;
}
export async function saveEyraConversation(title, messages, snapshotId, expectedOwnerId = null) {
  return saveEyraSnapshotForOwner({
    ownerId: expectedOwnerId, snapshotId, payload: snapshotPayload(title, messages),
    config: environment, signal: AbortSignal.timeout(15000),
    request: (url, init, expectedUserId) => sessionRequest(url, init, {
      auth: requireSupabase().auth, getUsableSession, invalidateAuthentication, expectedUserId,
    }),
    readJson: readProtectedJson,
  });
}
export async function renameEyraConversation(id, expectedVersion, requestedTitle, expectedOwnerId = null) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const title = typeof requestedTitle === 'string' ? requestedTitle.trim() : '';
  if (!uuid.test(id || '') || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1
    || !title || title.length > 180) {
    throw new Error('A valid saved conversation ID, version and title are required.');
  }
  const { client, owner } = await authenticatedClient(expectedOwnerId);
  const { data, error } = await client.from('eyra_conversations')
    .update({ title })
    .eq('user_id', owner).eq('id', id).eq('version', expectedVersion)
    .select('id,title,version').abortSignal(AbortSignal.timeout(15000));
  if (error || !Array.isArray(data) || data.length !== 1
    || data[0].id !== id || data[0].title !== title
    || data[0].version !== expectedVersion + 1) {
    throw new Error('Conversation rename was not confirmed. Reload it before retrying.');
  }
  return data[0];
}

export async function deleteEyraConversation(id, expectedVersion, expectedOwnerId = null) {
  if (!id || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1) throw new Error('Reload the snapshot before deleting it.');
  const { client, owner } = await authenticatedClient(expectedOwnerId);
  const { data, error } = await client.from('eyra_conversations').delete().eq('user_id', owner).eq('id', id).eq('version', expectedVersion).select('id').abortSignal(AbortSignal.timeout(15000));
  if (error || data?.length !== 1 || data[0].id !== id) throw new Error('Deletion was not confirmed. Reload saved conversations before retrying.');
}
export async function loadEyraConversation(id, signal, expectedOwnerId = null) {
  // Both reads belong to a single UI restore. A Clear or account switch must
  // be able to cancel them before an outdated transcript is committed.
  signal = signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000);
  signal?.throwIfAborted();
  const { client, owner } = await authenticatedClient(expectedOwnerId);
  signal?.throwIfAborted();
  const { data: thread, error } = await client.from('eyra_conversations')
    .select('id,title,version,updated_date').eq('user_id', owner).eq('id', id)
    .abortSignal(signal).single();
  signal?.throwIfAborted();
  if (error || !thread) throw new Error('Conversation not found.');
  const { data: rows, error: messagesError } = await client.from('eyra_messages')
    .select('role,content,sources,created_date').eq('user_id', owner).eq('conversation_id', id)
    .order('sequence_number', { ascending: false }).limit(30)
    .abortSignal(signal);
  signal?.throwIfAborted();
  if (messagesError) throw new Error('Conversation messages could not be loaded.');
  return { ...thread, messages: restoreEyraConversationMessages(Array.isArray(rows) ? rows.slice().reverse() : rows) };
}

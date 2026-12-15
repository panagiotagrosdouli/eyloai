import { environment } from '@/lib/config/env';
import { sessionRequest, readProtectedJson } from './auth/sessionRequest.mjs';
import { saveEyraSnapshotForOwner } from './eyra-snapshot-owner.mjs';
import { createEyraHistoryForOwner } from './eyra-history-owner.mjs';
import { getUsableSession, invalidateAuthentication, requireSupabase } from '@/lib/supabaseClient';
import { restoreEyraConversationMessages } from './eyra-cloud-history-restore.mjs';
import { snapshotPayload } from './eyra-snapshot.mjs';

function request(url, init, expectedUserId) {
  return sessionRequest(url, init, {
    auth: requireSupabase().auth, getUsableSession, invalidateAuthentication, expectedUserId,
  });
}
function history(ownerId, callerSignal) {
  const deadline = AbortSignal.timeout(15000);
  const signal = callerSignal ? AbortSignal.any([callerSignal, deadline]) : deadline;
  return createEyraHistoryForOwner({
    ownerId, config: environment, signal, request, readJson: readProtectedJson,
    restoreMessages: restoreEyraConversationMessages,
  });
}
export async function listEyraConversations(expectedOwnerId = null) {
  return history(expectedOwnerId).list();
}
export async function saveEyraConversation(title, messages, snapshotId, expectedOwnerId = null) {
  return saveEyraSnapshotForOwner({
    ownerId: expectedOwnerId, snapshotId, payload: snapshotPayload(title, messages),
    config: environment, signal: AbortSignal.timeout(15000), request, readJson: readProtectedJson,
  });
}
export async function renameEyraConversation(id, expectedVersion, requestedTitle, expectedOwnerId = null) {
  const title = typeof requestedTitle === 'string' ? requestedTitle.trim() : '';
  return history(expectedOwnerId).rename(id, expectedVersion, title);
}
export async function deleteEyraConversation(id, expectedVersion, expectedOwnerId = null) {
  return history(expectedOwnerId).remove(id, expectedVersion);
}
export async function loadEyraConversation(id, signal, expectedOwnerId = null) {
  return history(expectedOwnerId, signal).load(id);
}

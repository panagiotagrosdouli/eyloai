import { safeEyraCloudHistoryError } from './eyra-cloud-history.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const uncertain = () => new Error('Save was not confirmed. Retry without editing to reuse the same snapshot ID.');

/** The request adapter must pin the verified initiating user's bearer token. */
export async function saveEyraSnapshotForOwner({ ownerId, snapshotId, payload, config, request, readJson, signal }) {
  if (typeof ownerId !== 'string' || !ownerId.trim()) throw new Error('Sign in before saving a conversation.');
  if (typeof snapshotId !== 'string' || !UUID.test(snapshotId)) throw new Error('A valid snapshot ID is required.');
  if (!config?.ok || !config.values?.VITE_SUPABASE_URL || !config.values?.VITE_SUPABASE_ANON_KEY) {
    throw new Error('Cloud history is not configured.');
  }
  signal?.throwIfAborted();
  const origin = config.values.VITE_SUPABASE_URL.replace(/\/$/, '');
  let response, data;
  try {
    response = await request(origin + '/rest/v1/rpc/save_eyra_conversation_snapshot', {
      method: 'POST',
      headers: { apikey: config.values.VITE_SUPABASE_ANON_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ ...payload, p_snapshot_id: snapshotId }),
      cache: 'no-store', redirect: 'error', signal,
    }, ownerId);
    data = await readJson(response);
    signal?.throwIfAborted();
  } catch (error) {
    if (error?.code === 'SESSION_CHANGED') throw new Error('Your account changed. Reload saved conversations.');
    throw uncertain();
  }
  if (!response.ok) {
    if (['PGRST202', '42883', 'PGRST205', '42P01'].includes(data?.code)) {
      throw safeEyraCloudHistoryError(data, 'Cloud history is not activated.');
    }
    throw uncertain();
  }
  if (data?.id !== snapshotId || data?.user_id !== ownerId || data?.title !== payload.p_title
    || !Number.isSafeInteger(data?.version) || data.version < 1) {
    throw new Error('Save confirmation did not match this account and snapshot. Retry to verify.');
  }
  return data;
}

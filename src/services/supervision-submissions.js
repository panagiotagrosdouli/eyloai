import { getUsableSession, requireSupabase } from '@/lib/supabaseClient';

export async function submitSupervisionSnapshot({ requestId, reviewerId, title, content }, expectedOwnerId) {
  const session = await getUsableSession({ required: true, validate: true });
  if (!session?.user?.id || session.user.id !== expectedOwnerId) {
    throw Object.assign(new Error('Your account changed. Reload the supervision workspace before retrying.'), { code: 'ENTITY_OWNER_CHANGED' });
  }
  const { data, error } = await requireSupabase().rpc('submit_supervision_snapshot', {
    p_request_id: requestId,
    p_reviewer_id: reviewerId,
    p_title: title,
    p_content: content,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.id || row.user_id !== expectedOwnerId || row.request_id !== requestId || row.reviewer_id !== reviewerId || row.title !== title || row.content !== content) {
    throw new Error('The saved manuscript snapshot could not be verified. Your draft is retained; retry safely.');
  }
  const current = await getUsableSession({ required: true, validate: true });
  if (current?.user?.id !== expectedOwnerId) {
    throw Object.assign(new Error('Your account changed while the manuscript was being saved.'), { code: 'ENTITY_OWNER_CHANGED' });
  }
  return row;
}

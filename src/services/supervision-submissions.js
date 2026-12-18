import { getUsableSession, requireSupabase } from '@/lib/supabaseClient';
import { prepareSupervisionAttempt, verifySupervisionReceipt } from '@/lib/supervision-revisions.mjs';

export async function submitSupervisionSnapshot({ requestId, reviewerId, title, content }, expectedOwnerId) {
  const attempt = prepareSupervisionAttempt({requestId, reviewerId, title, content}, expectedOwnerId);
  const session = await getUsableSession({ required: true, validate: true, expectedUserId: expectedOwnerId });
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
  const row = verifySupervisionReceipt(data, attempt, expectedOwnerId);
  const current = await getUsableSession({ required: true, validate: true, expectedUserId: expectedOwnerId });
  if (current?.user?.id !== expectedOwnerId) {
    throw Object.assign(new Error('Your account changed while the manuscript was being saved.'), { code: 'ENTITY_OWNER_CHANGED' });
  }
  return row;
}

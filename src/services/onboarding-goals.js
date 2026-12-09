import { getUsableSession, requireSupabase } from '@/lib/supabaseClient';
import { workspaceDataError } from '@/lib/workspace-schema-error.mjs';

export async function saveOnboardingGoal(goal, expectedOwnerId) {
  const session = await getUsableSession({ required: true, validate: true, expectedUserId: expectedOwnerId });
  if (!session?.user?.id || session.user.id !== expectedOwnerId) {
    throw Object.assign(new Error('Your account changed. Reload onboarding before saving.'), { code: 'ENTITY_OWNER_CHANGED' });
  }
  const { data, error } = await requireSupabase().rpc('save_onboarding_life_goal', {
    p_expected_owner_id: expectedOwnerId,
    p_title: String(goal.title || '').trim(),
    p_area: goal.area,
  });
  if (error) throw workspaceDataError(error);
  const confirmedSession = await getUsableSession({ required: true, validate: true, expectedUserId: expectedOwnerId });
  if (confirmedSession?.user?.id !== expectedOwnerId) {
    throw Object.assign(new Error('Your account changed while saving. Reload onboarding before retrying.'), { code: 'ENTITY_OWNER_CHANGED' });
  }
  const row = Array.isArray(data) && data.length === 1 ? data[0] : data;
  if (!row?.id || row.user_id !== expectedOwnerId || row.data?.title !== String(goal.title || '').trim()) {
    throw new Error('The saved goal could not be verified. Reload onboarding before retrying.');
  }
  return row;
}

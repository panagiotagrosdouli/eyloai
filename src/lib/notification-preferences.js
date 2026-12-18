import { getUsableSession, requireSupabase } from '@/lib/supabaseClient';
import { normalizeMonitoringNotificationPreferences } from './notification-preferences.mjs';

export async function readAccountMonitoringNotificationPreferences() {
  const session = await getUsableSession({ required: true, validate: true });
  const userId = session.user.id;
  const { data, error } = await requireSupabase()
    .from('profiles')
    .select('user_id,data')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (data && data.user_id !== userId) throw new Error('Notification preference ownership could not be verified.');
  const currentSession = await getUsableSession({ required: true, validate: true });
  if (currentSession.user.id !== userId) {
    throw Object.assign(new Error('The signed-in account changed while loading notification preferences.'), { code: 'ENTITY_OWNER_CHANGED' });
  }
  return {
    userId,
    hasPreferences: Boolean(data?.data?.monitoring_notifications),
    preferences: normalizeMonitoringNotificationPreferences(data?.data?.monitoring_notifications),
  };
}

export async function saveAccountMonitoringNotificationPreferences(preferences, expectedUserId) {
  const session = await getUsableSession({ required: true, validate: true });
  const userId = session.user.id;
  if (expectedUserId && userId !== expectedUserId) {
    throw Object.assign(new Error('The signed-in account changed. Reload Settings before saving.'), { code: 'ENTITY_OWNER_CHANGED' });
  }
  const client = requireSupabase();
  const { data: current, error: readError } = await client.from('profiles')
    .select('user_id,data').eq('user_id', userId).maybeSingle();
  if (readError) throw readError;
  if (current && current.user_id !== userId) throw new Error('Notification preference ownership could not be verified.');
  const normalized = normalizeMonitoringNotificationPreferences(preferences);
  const { data, error } = await client.from('profiles')
    .upsert({ user_id: userId, data: { ...(current?.data || {}), monitoring_notifications: normalized } }, { onConflict: 'user_id' })
    .select('user_id,data')
    .single();
  if (error) throw error;
  const currentSession = await getUsableSession({ required: true, validate: true });
  if (currentSession.user.id !== userId || data?.user_id !== userId) {
    throw Object.assign(new Error('The account changed before preferences could be confirmed.'), { code: 'ENTITY_OWNER_CHANGED' });
  }
  return normalizeMonitoringNotificationPreferences(data.data?.monitoring_notifications);
}

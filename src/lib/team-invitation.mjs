/**
 * Join a team through the atomic database contract. A returned row is treated
 * as the persistence receipt; provider success without that receipt is not a
 * successful join.
 */
export async function acceptTeamInvitation(client, inviteId, teamId) {
  if (!client || typeof client.rpc !== 'function') throw new Error('Team service unavailable.');
  if (typeof inviteId !== 'string' || !inviteId || typeof teamId !== 'string' || !teamId) {
    throw new Error('Invitation is unavailable. Reload the team workspace.');
  }
  const { data, error } = await client.rpc('accept_team_invitation', { p_invite_id: inviteId });
  if (error) throw error;
  if (!data || data.status !== 'joined' || data.invite_id !== inviteId || data.team_id !== teamId
      || typeof data.member_id !== 'string' || !data.member_id) {
    throw new Error('The database did not confirm team membership. Reload to verify before retrying.');
  }
  return data;
}

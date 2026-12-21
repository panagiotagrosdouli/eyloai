// Client-side receipt verification; the database remains the authority for access.
const identifier = value => typeof value === 'string' && value.trim().length > 0 && value === value.trim();
const record = value => Boolean(value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value)));
const ownData = (value, key) => {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return Boolean(descriptor?.enumerable && Object.hasOwn(descriptor, 'value'));
};
const hasFields = (row, keys) => record(row) && keys.every(key => ownData(row, key));
const matches = (row, fields) => {
  if (!record(fields)) return false;
  const keys = Reflect.ownKeys(fields);
  return keys.length > 0 && keys.every(key => typeof key === 'string' && ownData(fields, key))
    && hasFields(row, keys) && keys.every(key => row[key] === fields[key]);
};
const unconfirmed = () => new Error('The saved collaboration change could not be verified. Reload before retrying.');

export function invitationBlocker(data, teamId, recipientId, ownerId) {
  if (!identifier(teamId) || !identifier(recipientId) || !identifier(ownerId)) return 'Choose a team and member.';
  const team = data.eylo_teams?.find(row => row.id === teamId);
  const members = data.eylo_team_members;
  const invites = data.eylo_team_invites;
  if (!team || !Array.isArray(members) || !Array.isArray(invites)
    || (team.user_id !== ownerId && !members.some(row => row.team_id === teamId && row.user_id === ownerId && row.role === 'admin')))
    return 'Only the team owner or an administrator can invite members.';
  if (recipientId === ownerId || recipientId === team.user_id
    || members.some(row => row.team_id === teamId && row.user_id === recipientId))
    return 'This person already belongs to the team.';
  if (!data.eylo_directory?.some(row => row.user_id === recipientId && row.visible === true))
    return 'Choose a visible directory member.';
  if (invites.some(row => row.team_id === teamId && row.recipient_id === recipientId && row.status === 'pending'))
    return 'This person already has a pending invitation.';
  return '';
}

export function requireCollaborationInsert(rows, ownerId, payload) {
  const row = Array.isArray(rows) && rows.length === 1 ? rows[0] : null;
  if (!identifier(ownerId) || !hasFields(row, ['id', 'user_id']) || !identifier(row.id) || row.user_id !== ownerId || !matches(row, payload)) throw unconfirmed();
  return row;
}

export function requireCollaborationUpdate(changed, original, patch) {
  if (!hasFields(original, ['id', 'user_id']) || !identifier(original.id) || !identifier(original.user_id)
      || !hasFields(changed, ['id', 'user_id', 'updated_date']) || changed.id !== original.id || changed.user_id !== original.user_id
      || typeof changed.updated_date !== 'string' || !Number.isFinite(Date.parse(changed.updated_date))
      || !matches(changed, patch)) throw unconfirmed();
  for (const key of ['recipient_id', 'team_id']) {
    if (Object.hasOwn(original, key) && (!ownData(original, key) || !ownData(changed, key) || changed[key] !== original[key])) throw unconfirmed();
  }
  return changed;
}

export function requireTeamRoleReceipt(receipt, member, role) {
  if (!['admin', 'member'].includes(role) || !hasFields(member, ['id', 'team_id', 'user_id']) || !identifier(member.id) || !identifier(member.team_id) || !identifier(member.user_id)
      || !receipt || !matches(receipt, {id: member.id, team_id: member.team_id, user_id: member.user_id, role})) throw unconfirmed();
  return receipt;
}

export function requireTeamRemovalReceipt(receipt, member) {
  if (!hasFields(member, ['team_id', 'user_id']) || !identifier(member.team_id) || !identifier(member.user_id) || !receipt
      || !matches(receipt, {removed: true, team_id: member.team_id, user_id: member.user_id})) throw unconfirmed();
  return receipt;
}

export function directoryProfilePatch(visible, name, about, profile) {
  if (visible === false && !profile?.visible) throw unconfirmed();
  if (profile && !identifier(profile.updated_date)) throw unconfirmed();
  if (visible === false) return { visible: false };
  if (visible !== true || typeof name !== 'string' || !name.trim() || typeof about !== 'string') throw unconfirmed();
  return { visible: true, display_name: name.trim(), about };
}

export function requireDirectoryReceipt(row, ownerId, patch) {
  if (!identifier(ownerId) || !matches(row, { user_id: ownerId }) || !matches(row, patch)
      || typeof patch.visible !== 'boolean'
      || (patch.visible && (!identifier(patch.display_name) || typeof patch.about !== 'string'))) throw unconfirmed();
  return row;
}

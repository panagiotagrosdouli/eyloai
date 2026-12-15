// Client-side receipt verification; the database remains the authority for access.
const identifier = value => typeof value === 'string' && value.trim().length > 0;
const matches = (row, fields) => Object.entries(fields).every(([key, value]) => Object.hasOwn(row, key) && row[key] === value);
const unconfirmed = () => new Error('The saved collaboration change could not be verified. Reload before retrying.');

export function requireCollaborationInsert(rows, ownerId, payload) {
  const row = Array.isArray(rows) && rows.length === 1 ? rows[0] : null;
  if (!identifier(ownerId) || !identifier(row?.id) || row.user_id !== ownerId || !matches(row, payload)) throw unconfirmed();
  return row;
}

export function requireCollaborationUpdate(changed, original, patch) {
  if (!identifier(original?.id) || !identifier(original?.user_id) || !changed || changed.id !== original.id || changed.user_id !== original.user_id
      || typeof changed.updated_date !== 'string' || !Number.isFinite(Date.parse(changed.updated_date))
      || !matches(changed, patch)) throw unconfirmed();
  for (const key of ['recipient_id', 'team_id']) {
    if (Object.hasOwn(original, key) && changed[key] !== original[key]) throw unconfirmed();
  }
  return changed;
}

export function requireTeamRoleReceipt(receipt, member, role) {
  if (!['admin', 'member'].includes(role) || !identifier(member?.id) || !identifier(member?.team_id) || !identifier(member?.user_id)
      || !receipt || !matches(receipt, {id: member.id, team_id: member.team_id, user_id: member.user_id, role})) throw unconfirmed();
  return receipt;
}

export function requireTeamRemovalReceipt(receipt, member) {
  if (!identifier(member?.team_id) || !identifier(member?.user_id) || !receipt
      || !matches(receipt, {removed: true, team_id: member.team_id, user_id: member.user_id})) throw unconfirmed();
  return receipt;
}

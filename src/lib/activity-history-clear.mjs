/**
 * Bind an explicitly confirmed clear to the initiating identity.
 * No request is sent for a missing or changed account.
 * @param {{expectedOwnerId: string, getCurrentUser: () => Promise<{id?: string}>, deleteForOwner: (id: string) => Promise<void>, publish: (id: string) => void}} options
 */
export async function clearOwnedActivityHistory({ expectedOwnerId, getCurrentUser, deleteForOwner, publish }) {
  if (typeof expectedOwnerId !== 'string' || !expectedOwnerId.trim()) {
    throw Object.assign(new Error('The activity history account must be confirmed.'), { code: 'ENTITY_OWNER_CHANGED' });
  }
  const user = await getCurrentUser();
  if (user?.id !== expectedOwnerId) {
    throw Object.assign(new Error('The signed-in account changed. Reload this workspace.'), { code: 'ENTITY_OWNER_CHANGED' });
  }
  // Even if the session changes after validation, the filter remains the
  // original confirmed owner. Existing database RLS is still required.
  await deleteForOwner(expectedOwnerId);
  publish(expectedOwnerId);
  return { cleared: true };
}

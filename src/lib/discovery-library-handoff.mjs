// UI handoff only. The canonical scholarly saver owns identity, deduplication
// and persistence; this layer checks account and receipt before showing success.
export async function confirmDiscoveryLibrarySave({ paper, ownerId, entities, savePaper, identifyPaper, validateOwner, isCurrent }) {
  const assertCurrent = () => {
    if (!ownerId || !isCurrent()) throw new Error('Research account changed.');
  };
  assertCurrent();
  const identity = identifyPaper(paper);
  if (!identity.sourceId) throw new Error('The paper has no stable source identifier.');
  await validateOwner(ownerId);
  assertCurrent();
  const record = await savePaper({ entities, paper, expectedOwnerId: ownerId });
  await validateOwner(ownerId);
  assertCurrent();
  if (typeof record?.id !== 'string' || !record.id.trim() || record.user_id !== ownerId
      || (record.source_id !== identity.sourceId
          && identifyPaper({ doi: record.doi, id: record.source_id }).sourceId !== identity.sourceId)) {
    throw new Error('The Library save could not be verified.');
  }
  return record.id;
}

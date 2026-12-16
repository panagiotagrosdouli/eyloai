// UI handoff only. The canonical scholarly saver owns identity, deduplication
// and persistence; this layer checks account and receipt before showing success.
const SAVED_RECORD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  // A stable source match cannot override contradictory DOI metadata.
  const reportedDoi = record?.doi;
  const conflictingDoi = identity.sourceId.startsWith('doi:')
    && reportedDoi != null && reportedDoi !== ''
    && identifyPaper({ doi: reportedDoi }).sourceId !== identity.sourceId;
  if (typeof record?.id !== 'string' || !SAVED_RECORD_ID.test(record.id) || record.user_id !== ownerId || conflictingDoi
      || (record.source_id !== identity.sourceId
          && identifyPaper({ doi: record.doi, id: record.source_id }).sourceId !== identity.sourceId)) {
    throw new Error('The Library save could not be verified.');
  }
  return record.id;
}

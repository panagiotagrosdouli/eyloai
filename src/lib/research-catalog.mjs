export const RESEARCH_CATALOG_LIMIT = 100;
const LEGACY_RESEARCH_CATALOG_KEY = 'eylo.research-data-catalog.v1';

/** Legacy key retained only so account deletion can clean pre-cloud browser data. */
export function researchCatalogStorageKey(userId) {
  if (typeof userId !== 'string' || !userId.trim() || userId.length > 200) return null;
  return `${LEGACY_RESEARCH_CATALOG_KEY}:${encodeURIComponent(userId.trim())}`;
}

/** Do not expose a previously loaded account's metadata while another owner loads. */
export function getResearchCatalogEntriesForOwner(snapshot, owner) {
  if (typeof owner !== 'string' || !owner || snapshot?.owner !== owner || !Array.isArray(snapshot.entries)) return [];
  return snapshot.entries;
}

/** Validate the metadata accepted by both the client and the database. */
export function normalizeResearchCatalogEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error('Catalog entry must be a metadata record.');
  const fileName = typeof entry.fileName === 'string' ? entry.fileName.trim() : '';
  if (!fileName || fileName.length > 255 || /[\u0000-\u001f]/.test(fileName)) {
    throw new Error('Catalog entries need a valid file name of 255 characters or fewer.');
  }
  for (const [label, value, maximum] of [
    ['File size', entry?.byteLength, 5 * 1024 * 1024],
    ['Row count', entry?.rowCount, 10_000],
    ['Column count', entry?.columnCount, 50],
  ]) {
    if (!Number.isSafeInteger(value) || value < 0 || value > maximum) {
      throw new Error(`${label} is outside the supported Research Data Lab limits.`);
    }
  }
  if (entry.columnCount < 1 || entry.rowCount < 1) {
    throw new Error('Catalog entries need at least one row and one column.');
  }
  const sha256 = entry.sha256 == null ? null : entry.sha256;
  if (sha256 !== null && (typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256))) {
    throw new Error('Catalog fingerprints must be complete lowercase SHA-256 values.');
  }
  const addedAt = typeof entry.addedAt === 'string' ? entry.addedAt : '';
  if (!Number.isFinite(Date.parse(addedAt))) throw new Error('Catalog entries need a valid saved date.');
  const id = typeof entry.id === 'string' ? entry.id : '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('Catalog entries need a valid identifier.');
  }
  return { id, fileName, sha256, byteLength: entry.byteLength, rowCount: entry.rowCount, columnCount: entry.columnCount, addedAt };
}

/** Export only user-selected metadata; the CSV contents are never included. */
export function exportResearchCatalogJson(entries) {
  if (!Array.isArray(entries)) throw new Error('Catalog export requires a metadata collection.');
  const safeEntries = Array.from(entries, normalizeResearchCatalogEntry);
  if (safeEntries.length > RESEARCH_CATALOG_LIMIT) throw new Error(`Catalog export exceeds the ${RESEARCH_CATALOG_LIMIT}-entry limit.`);
  if (new Set(safeEntries.map((item) => item.id.toLowerCase())).size !== safeEntries.length) throw new Error('Catalog export contains duplicate entry identifiers.');
  return JSON.stringify({
    format: 'eylo-research-catalog-v2',
    exportedAt: new Date().toISOString(),
    rawDataIncluded: false,
    anonymityGuaranteed: false,
    entries: safeEntries,
    scope: 'User-scoped EYLO cloud catalog metadata and optional SHA-256 fingerprints; source rows are never stored or included.',
  }, null, 2);
}

/** Validate the bounded catalog before presenting it as saved metadata. */
export function verifyResearchCatalogRows(rows) {
  if (!Array.isArray(rows) || rows.length > RESEARCH_CATALOG_LIMIT) throw new Error('Catalog response could not be verified.');
  const entries = Array.from(rows, row => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Catalog response could not be verified.');
    return normalizeResearchCatalogEntry({ ...row, addedAt: row.addedAt ?? row.created_date });
  });
  if (new Set(entries.map(row => row.id.toLowerCase())).size !== entries.length) throw new Error('Catalog response contains duplicate identifiers.');
  return entries;
}

/** Generic entity creation assigns a database ID; compare the submitted metadata, not the temporary ID. */
export function verifyResearchCatalogSave(saved, expected) {
  const [entry] = verifyResearchCatalogRows([saved]);
  const intended = normalizeResearchCatalogEntry(expected);
  for (const key of ['fileName', 'sha256', 'byteLength', 'rowCount', 'columnCount']) {
    if (entry[key] !== intended[key]) throw new Error('Catalog save could not be verified. Reload before retrying.');
  }
  if (Date.parse(entry.addedAt) !== Date.parse(intended.addedAt)) throw new Error('Catalog save timestamp could not be verified. Reload before retrying.');
  return entry;
}

/** A refreshed entry must match both the receipt identity and its metadata. */
export function verifyResearchCatalogRefresh(rows, saved) {
  const entries = verifyResearchCatalogRows(rows);
  const matching = entries.find(entry => entry.id === saved?.id);
  if (!matching) throw new Error('Saved entry was not found in the loaded catalog.');
  return verifyResearchCatalogSave(matching, saved);
}

export function verifyResearchCatalogDelete(receipt, id) {
  validateResearchCatalogDeletionIds([id]);
  if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt) || !Object.hasOwn(receipt, 'id') || receipt.id !== id) {
    throw new Error('Catalog deletion could not be verified. Reload before retrying.');
  }
}

/** A bounded, unique canonical ID set for the exact deletion readback. */
export function validateResearchCatalogDeletionIds(ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > RESEARCH_CATALOG_LIMIT ||
      Array.from(ids).some(id => typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) ||
      new Set(ids.map(id => id.toLowerCase())).size !== ids.length) {
    throw new Error('Catalog deletion identifiers could not be verified.');
  }
  return [...ids];
}

/** An exact owner-and-ID read must return an empty array, never a partial list. */
export function verifyResearchCatalogAbsence(rows) {
  if (!Array.isArray(rows) || rows.length !== 0) throw new Error('Catalog deletion could not be confirmed by exact identifier readback.');
}

/** Compare local file identity with one validated catalog record; filenames are not identity. */
export function compareResearchCatalogFingerprint(entry, local) {
  let saved;
  try { saved = normalizeResearchCatalogEntry(entry); } catch { return 'unavailable'; }
  if (!saved.sha256 || typeof local?.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(local.sha256) || !Number.isSafeInteger(local?.byteLength) || local.byteLength < 0) return 'unavailable';
  if (saved.sha256 !== local.sha256) return 'different';
  if (saved.byteLength !== local.byteLength) return 'inconsistent';
  return 'match';
}

// Pure, read-only comparison. Never generate SQL or authorize migration repair.
const VERSIONED_SQL = /^(\d{8,14})_[a-z0-9_]+\.sql$/i;
const VERSION = /^\d{8,14}$/;
const MD5 = /^[a-f0-9]{32}$/i;

export function compareMigrationHistory(remoteEntries, localFiles) {
  if (!Array.isArray(remoteEntries) || !Array.isArray(localFiles)) {
    throw new TypeError('Migration inventories must be arrays.');
  }
  const remoteVersions = new Set();
  const localVersions = new Map();
  for (const item of remoteEntries) {
    const version = typeof item === 'string' ? item : item?.version;
    if (typeof version !== 'string' || !VERSION.test(version) || remoteVersions.has(version)) {
      throw new Error('Invalid or duplicate remote migration version.');
    }
    remoteVersions.add(version);
  }
  for (const filename of localFiles) {
    const match = typeof filename === 'string' && VERSIONED_SQL.exec(filename);
    if (!match) throw new Error('Invalid local migration filename.');
    const version = match[1];
    const files = localVersions.get(version) || [];
    files.push(filename);
    localVersions.set(version, files);
  }
  const ambiguousLocalVersions = [...localVersions]
    .filter(([, files]) => files.length > 1)
    .map(([version, files]) => ({ version, files: [...files].sort() }))
    .sort((a, b) => a.version.localeCompare(b.version));
  const exactMatches = [...remoteVersions]
    .filter(version => localVersions.get(version)?.length === 1)
    .sort();
  return {
    remote_count: remoteVersions.size,
    local_count: localFiles.length,
    matching_versions: exactMatches,
    ambiguous_local_versions: ambiguousLocalVersions,
    remote_only_versions: [...remoteVersions].filter(version => !localVersions.has(version)).sort(),
    local_only_files: [...localVersions].filter(([version]) => !remoteVersions.has(version)).flatMap(([, files]) => files).sort(),
    remote_history_verified: remoteVersions.size > 0 && ambiguousLocalVersions.length === 0 && [...remoteVersions].every(version => localVersions.get(version)?.length === 1),
    remote_application_authorized: false,
    note: 'Read-only version comparison. Do not rename migrations, repair history, apply SQL or reset a branch from this output.',
  };
}

/**
 * Read-only full-content comparison. MD5 is accepted only as a historical
 * equality fingerprint supplied by Supabase; it is not an authenticity check.
 * An output of `verified` describes migration-file history only, never schema
 * equivalence or authorization to mutate a database.
 */
export function reconcileMigrationFingerprints(remoteEntries, localEntries, schemaEvidence, versionAliases = []) {
  if (!Array.isArray(remoteEntries) || !Array.isArray(localEntries)) {
    throw new TypeError('Migration fingerprint inventories must be arrays.');
  }
  if (!Array.isArray(versionAliases)) throw new TypeError('Migration version aliases must be an array.');
  const remoteVersions = new Set();
  const localNames = new Set();
  const remote = remoteEntries.map((item) => {
    if (!item || typeof item !== 'object' || typeof item.version !== 'string'
      || !VERSION.test(item.version) || typeof item.name !== 'string'
      || !/^[a-z0-9_]+$/i.test(item.name) || typeof item.sql_md5 !== 'string'
      || !MD5.test(item.sql_md5) || remoteVersions.has(item.version)) {
      throw new Error('Invalid or duplicate remote migration fingerprint.');
    }
    remoteVersions.add(item.version);
    return { version: item.version, name: item.name, sql_md5: item.sql_md5.toLowerCase() };
  }).sort((a, b) => a.version.localeCompare(b.version));
  const local = localEntries.map((item) => {
    const filename = typeof item === 'string' ? item : item?.filename;
    const digest = typeof item === 'string' ? undefined : item?.sql_md5;
    const match = typeof filename === 'string' && VERSIONED_SQL.exec(filename);
    if (!match || typeof digest !== 'string' || !MD5.test(digest) || localNames.has(filename)) {
      throw new Error('Invalid or duplicate local migration fingerprint.');
    }
    localNames.add(filename);
    return { filename, version: match[1], sql_md5: digest.toLowerCase(), name: filename.slice(match[1].length + 1, -4) };
  }).sort((a, b) => a.filename.localeCompare(b.filename));

  const byVersion = new Map();
  const byDigest = new Map();
  const add = (map, key, value) => map.set(key, [...(map.get(key) || []), value]);
  for (const item of local) {
    add(byVersion, item.version, item);
    add(byDigest, item.sql_md5, item);
  }
  const exactVersionFiles = new Set(remote.flatMap((item) => {
    const candidates = byVersion.get(item.version) || [];
    return candidates.length === 1 ? [candidates[0].filename] : [];
  }));
  const remoteByVersion = new Map(remote.map((item) => [item.version, item]));
  const localByFilename = new Map(local.map((item) => [item.filename, item]));
  const aliasesByRemoteVersion = new Map();
  const aliasedLocalFiles = new Set();
  for (const alias of versionAliases) {
    if (!alias || typeof alias !== 'object'
      || typeof alias.remote_version !== 'string' || !VERSION.test(alias.remote_version)
      || typeof alias.remote_name !== 'string' || !/^[a-z0-9_]+$/i.test(alias.remote_name)
      || typeof alias.local_version !== 'string' || !VERSION.test(alias.local_version)
      || typeof alias.local_filename !== 'string' || !VERSIONED_SQL.test(alias.local_filename)
      || typeof alias.sql_md5 !== 'string' || !MD5.test(alias.sql_md5)
      || aliasesByRemoteVersion.has(alias.remote_version)
      || aliasedLocalFiles.has(alias.local_filename)) {
      throw new Error('Invalid, duplicate, or ambiguous migration version alias.');
    }
    const remoteItem = remoteByVersion.get(alias.remote_version);
    const localItem = localByFilename.get(alias.local_filename);
    if (!remoteItem || !localItem
      || remoteItem.name !== alias.remote_name
      || remoteItem.sql_md5 !== alias.sql_md5.toLowerCase()
      || localItem.version !== alias.local_version
      || localItem.version === alias.remote_version
      || localItem.sql_md5 !== alias.sql_md5.toLowerCase()
      || (byVersion.get(alias.remote_version) || []).length > 0
      || exactVersionFiles.has(alias.local_filename)) {
      throw new Error('Migration version alias does not match the remote and local fingerprints.');
    }
    aliasesByRemoteVersion.set(alias.remote_version, {
      ...alias,
      sql_md5: alias.sql_md5.toLowerCase(),
      local: localItem,
    });
    aliasedLocalFiles.add(alias.local_filename);
  }
  const unmatchedRemoteDigests = new Map();
  const unmatchedRemoteNames = new Map();
  for (const item of remote) {
    if ((byVersion.get(item.version) || []).length === 0) {
      add(unmatchedRemoteDigests, item.sql_md5, item);
      add(unmatchedRemoteNames, item.name, item);
    }
  }
  const usedLocal = new Set();
  const remoteInventory = remote.map((item) => {
    const versionCandidates = byVersion.get(item.version) || [];
    const digestCandidates = byDigest.get(item.sql_md5) || [];
    const alias = aliasesByRemoteVersion.get(item.version);
    let status;
    let localMatches = [];
    let reason;
    if (versionCandidates.length > 1) {
      status = 'UNKNOWN';
      localMatches = versionCandidates;
      reason = 'ambiguous_local_mapping';
    } else if (versionCandidates.length === 1) {
      const candidate = versionCandidates[0];
      localMatches = [candidate];
      usedLocal.add(candidate.filename);
      if (candidate.sql_md5 === item.sql_md5) status = 'EXACT_VERSION_AND_CONTENT_MATCH';
      else { status = 'CONTENT_DIVERGENCE'; reason = 'same_version_different_fingerprint'; }
    } else if (alias) {
      localMatches = [alias.local];
      if (usedLocal.has(alias.local.filename)) {
        status = 'UNKNOWN';
        reason = 'local_migration_already_matched';
      } else {
        usedLocal.add(alias.local.filename);
        status = 'VERIFIED_SEMANTIC_EQUIVALENCE';
        reason = 'explicit_version_alias_with_matching_fingerprint';
      }
    } else if (digestCandidates.length > 1) {
      status = 'UNKNOWN';
      localMatches = digestCandidates;
      reason = 'ambiguous_fingerprint_mapping';
    } else if (digestCandidates.length === 1) {
      const candidate = digestCandidates[0];
      localMatches = [candidate];
      if (exactVersionFiles.has(candidate.filename)) {
        status = 'UNKNOWN';
        reason = 'fingerprint_claims_exact_version_mapping';
      } else if (aliasedLocalFiles.has(candidate.filename)) {
        status = 'UNKNOWN';
        reason = 'fingerprint_claims_reviewed_alias_mapping';
      } else if ((unmatchedRemoteDigests.get(item.sql_md5) || []).length > 1) {
        status = 'UNKNOWN';
        reason = 'ambiguous_remote_fingerprint';
      } else if (usedLocal.has(candidate.filename)) {
        status = 'UNKNOWN';
        reason = 'local_migration_already_matched';
      } else {
        usedLocal.add(candidate.filename);
        status = 'CONTENT_MATCH_VERSION_MISMATCH';
        reason = 'identical_fingerprint_different_version';
      }
    } else {
      const sameName = local.filter((candidate) => candidate.name === item.name);
      if (sameName.length === 1) {
        const [candidate] = sameName;
        localMatches = sameName;
        if (exactVersionFiles.has(candidate.filename)) {
          status = 'UNKNOWN';
          reason = 'name_claims_exact_version_mapping';
        } else if (aliasedLocalFiles.has(candidate.filename)) {
          status = 'UNKNOWN';
          reason = 'name_claims_reviewed_alias_mapping';
        } else if ((unmatchedRemoteNames.get(item.name) || []).length > 1) {
          status = 'UNKNOWN';
          reason = 'ambiguous_remote_name';
        } else if (usedLocal.has(candidate.filename)) {
          status = 'UNKNOWN';
          reason = 'local_migration_already_matched';
        } else {
          usedLocal.add(candidate.filename);
          status = 'CONTENT_DIVERGENCE';
          reason = 'same_name_different_fingerprint';
        }
      } else {
        status = sameName.length > 1 ? 'UNKNOWN' : 'REMOTE_ONLY';
        localMatches = sameName;
        reason = sameName.length > 1 ? 'ambiguous_name_mapping' : 'no_local_content_match';
      }
    }
    return {
      remote_version: item.version,
      remote_name: item.name,
      remote_sql_md5: item.sql_md5,
      status,
      local_matches: localMatches.map(({ filename, version, sql_md5 }) => ({ filename, version, sql_md5 })),
      fingerprint_ambiguous: digestCandidates.length > 1,
      fingerprint_candidates: digestCandidates.map(({ filename, version }) => ({ filename, version })),
      ...(reason ? { reason } : {}),
    };
  });
  const localInventory = local
    .filter((item) => !usedLocal.has(item.filename))
    .map(({ filename, version, sql_md5 }) => ({ filename, version, sql_md5, status: 'LOCAL_ONLY' }))
    .sort((a, b) => a.filename.localeCompare(b.filename));
  const counts = Object.fromEntries([
    'EXACT_VERSION_AND_CONTENT_MATCH', 'CONTENT_MATCH_VERSION_MISMATCH',
    'VERIFIED_SEMANTIC_EQUIVALENCE', 'CONTENT_DIVERGENCE', 'REMOTE_ONLY',
    'LOCAL_ONLY', 'PENDING', 'UNKNOWN',
  ].map((status) => [status, remoteInventory.filter((entry) => entry.status === status).length
    + localInventory.filter((entry) => entry.status === status).length]));
  const verified = remoteInventory.every((entry) => entry.status === 'EXACT_VERSION_AND_CONTENT_MATCH');
  const schemaComparison = schemaEvidence
    ? compareSchemaEvidence(schemaEvidence.expected, schemaEvidence.observed)
    : { status: 'UNVERIFIED', missing: [], differing: [], unexpected: [] };
  return {
    schema_version: 1,
    fingerprint_algorithm: 'md5',
    remote_count: remote.length,
    local_count: local.length,
    remote_inventory: remoteInventory,
    local_inventory: localInventory,
    status_counts: counts,
    version_aliases_verified: counts.VERIFIED_SEMANTIC_EQUIVALENCE,
    remote_history_verified: remote.length > 0 && verified,
    schema_comparison: schemaComparison,
    schema_equivalence_verified: false,
    remote_application_authorized: false,
    note: 'Read-only content fingerprint comparison. Explicit aliases identify byte-identical SQL under different versions; they do not verify synchronized history, full schema equivalence, or authorize database mutations. MD5 is historical equality evidence, not authenticity.',
  };
}

/** Compare explicit, caller-supplied catalog expectations with a read-only observation. */
export function compareSchemaEvidence(expected, observed) {
  const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  if (!isRecord(expected) || !isRecord(observed) || Object.keys(expected).length === 0) {
    return { status: 'UNVERIFIED', missing: [], differing: [], unexpected: [] };
  }
  const stable = (value) => {
    if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
    if (isRecord(value)) return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
    return JSON.stringify(value);
  };
  const keys = Object.keys(expected).sort();
  const missing = keys.filter((key) => !Object.hasOwn(observed, key));
  const differing = keys.filter((key) => Object.hasOwn(observed, key) && stable(expected[key]) !== stable(observed[key]));
  const unexpected = Object.keys(observed).filter((key) => !Object.hasOwn(expected, key)).sort();
  return {
    status: missing.length || differing.length || unexpected.length ? 'DIFFERENT' : 'MATCH',
    missing,
    differing,
    unexpected,
  };
}

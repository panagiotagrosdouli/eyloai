import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const filePattern = /^(\d{8}|\d{14})_([a-z0-9_]+)\.sql$/i;
const digest = value => createHash('md5').update(value).digest('hex');

/** Compare a read-only registry snapshot to local SQL bytes. Historical MD5
 * equality is not a schema, ordering, security or execution attestation.
 * This module cannot connect to Supabase or authorize remote application.
 */
export function inspectMigrationRegistry(remote, sources) {
  if (!Array.isArray(remote) || !sources || typeof sources !== 'object' || Array.isArray(sources)) {
    throw new Error('Invalid registry snapshot or migration inventory.');
  }
  const local = Object.entries(sources).map(([filename, bytes]) => {
    const match = filePattern.exec(filename);
    if (!match || !(typeof bytes === 'string' || Buffer.isBuffer(bytes))) throw new Error('Invalid local migration entry.');
    return { filename, version: match[1], sql_md5: digest(bytes) };
  });
  const seen = new Set();
  for (const row of remote) {
    if (typeof row?.version !== 'string' || !/^\d{14}$/.test(row.version) || seen.has(row.version)
      || typeof row.name !== 'string' || !/^[a-z0-9_]+$/i.test(row.name)
      || row.statement_count !== 1 || typeof row.sql_md5 !== 'string' || !/^[a-f0-9]{32}$/.test(row.sql_md5)) {
      throw new Error('Malformed, duplicate or unsupported remote registry entry; inspect statement boundaries manually.');
    }
    seen.add(row.version);
  }
  const duplicates = [...new Set(local.map(row => row.version).filter((version,index,all) => all.indexOf(version) !== index))];
  const matches = remote.map(row => {
    const versionMatches = local.filter(file => file.version === row.version);
    const contentMatches = local.filter(file => file.sql_md5 === row.sql_md5);
    let status;
    if (versionMatches.length > 1 || contentMatches.length > 1) status = 'AMBIGUOUS';
    else if (versionMatches.length === 1) status = versionMatches[0].sql_md5 === row.sql_md5 ? 'EXACT' : 'VERSION_CONTENT_CONFLICT';
    else if (contentMatches.length === 1) status = 'VERSION_ALIAS_CANDIDATE';
    else status = 'NO_CONTENT_MATCH';
    return { version: row.version, name: row.name, status, version_matches: versionMatches.map(f => f.filename), content_matches: contentMatches.map(f => f.filename) };
  });
  const localWithoutContentMatch = local.filter(file => !remote.some(row => row.sql_md5 === file.sql_md5)).map(file => file.filename);
  const localLegacyVersions = local.filter(file => file.version.length !== 14).map(file => file.filename);
  const registryAligned = remote.length > 0 && local.length > 0 && !duplicates.length && !localLegacyVersions.length && !localWithoutContentMatch.length
    && local.length === remote.length && matches.every(row => row.status === 'EXACT');
  return {
    registry_aligned: registryAligned, remote_application_authorized: false, schema_equivalence_verified: false,
    remote_count: remote.length, local_count: local.length, matches, duplicate_local_versions: duplicates,
    local_legacy_versions: localLegacyVersions, local_without_content_match: localWithoutContentMatch,
    note: 'Read-only content comparison. An alias candidate is not permission to repair migration history. Unmatched local files are not proof that their schema changes are absent.',
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const snapshot = JSON.parse(readFileSync(process.argv[2], 'utf8'));
    const dir = fileURLToPath(new URL('../supabase/migrations/', import.meta.url));
    const sources = Object.fromEntries(readdirSync(dir).filter(name => name.endsWith('.sql')).sort().map(name => [name, readFileSync(resolve(dir, name))]));
    const report = inspectMigrationRegistry(snapshot, sources);
    console.log(JSON.stringify(report, null, 2));
    if (!report.registry_aligned) process.exitCode = 1;
  } catch {
    console.error('Migration registry inspection could not be completed. No remote application is authorized.');
    process.exitCode = 1;
  }
}

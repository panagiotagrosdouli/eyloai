// Pure, read-only snapshot comparison. Neither matches nor diffs authorize hosted mutations.
const VERSION = /^\d{8,14}$/;
const NAME = /^[a-z0-9_]+$/i;
const MD5 = /^[a-f0-9]{32}$/i;

function normalize(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)
    || typeof snapshot.project_ref !== 'string' || !/^[a-z0-9]{20}$/.test(snapshot.project_ref)
    || snapshot.fingerprint_algorithm !== 'md5'
    || !Array.isArray(snapshot.migrations) || snapshot.migrations.length === 0) {
    throw new TypeError('Expected a nonempty, project-scoped MD5 migration inventory.');
  }
  const versions = new Map();
  for (const item of snapshot.migrations) {
    if (!item || typeof item !== 'object' || Array.isArray(item)
      || typeof item.version !== 'string' || !VERSION.test(item.version)
      || typeof item.name !== 'string' || !NAME.test(item.name)
      || typeof item.sql_md5 !== 'string' || !MD5.test(item.sql_md5)
      || versions.has(item.version)) {
      throw new TypeError('Invalid or duplicate migration record; full fingerprint coverage is required.');
    }
    versions.set(item.version, { name: item.name, sql_md5: item.sql_md5.toLowerCase() });
  }
  return { project_ref: snapshot.project_ref, versions };
}

export function compareRemoteMigrationSnapshots(expectedSnapshot, observedSnapshot) {
  const expected = normalize(expectedSnapshot);
  const observed = normalize(observedSnapshot);
  const projectMatches = expected.project_ref === observed.project_ref;
  const missing = [...expected.versions.keys()].filter(v => !observed.versions.has(v)).sort();
  const added = [...observed.versions.keys()].filter(v => !expected.versions.has(v)).sort();
  const changed = [...expected.versions.keys()].filter(v => observed.versions.has(v))
    .flatMap(version => {
      const a = expected.versions.get(version);
      const b = observed.versions.get(version);
      const fields = ['name', 'sql_md5'].filter(key => a[key] !== b[key]);
      return fields.length ? [{ version, fields }] : [];
    }).sort((a, b) => a.version.localeCompare(b.version));
  const unchanged = projectMatches && !missing.length && !added.length && !changed.length;
  return {
    status: !projectMatches ? 'WRONG_PROJECT' : unchanged ? 'UNCHANGED' : 'DRIFT_DETECTED',
    expected_project_ref: expected.project_ref,
    observed_project_ref: observed.project_ref,
    expected_count: expected.versions.size,
    observed_count: observed.versions.size,
    missing_versions: missing,
    added_versions: added,
    changed_versions: changed,
    unchanged,
    remote_application_authorized: false,
    note: 'Read-only inventory comparison only; a matching snapshot never establishes schema equivalence or authorizes migration repair or db push.',
  };
}

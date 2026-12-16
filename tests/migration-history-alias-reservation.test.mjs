import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileMigrationFingerprints } from '../scripts/integration/migration-history-diff.mjs';

for (const collision of ['name', 'fingerprint']) {
  for (const earlier of [true, false]) {
    test(`reviewed alias is reserved against ${earlier ? 'earlier' : 'later'} ${collision} guesses`, () => {
      const digest = 'a'.repeat(32);
      const local = [{ filename: '20261129163113_original.sql', sql_md5: digest }];
      const aliasVersion = earlier ? '20261129163112' : '20261129163111';
      const otherVersion = earlier ? '20261129163111' : '20261129163112';
      const remote = [
        { version: otherVersion, name: collision === 'name' ? 'original' : 'other', sql_md5: collision === 'name' ? 'b'.repeat(32) : digest },
        { version: aliasVersion, name: 'renamed', sql_md5: digest },
      ];
      const aliases = [{
        remote_version: aliasVersion, remote_name: 'renamed', local_version: '20261129163113',
        local_filename: local[0].filename, sql_md5: digest,
      }];
      const result = reconcileMigrationFingerprints(remote, local, undefined, aliases);
      const byVersion = new Map(result.remote_inventory.map(row => [row.remote_version, row]));
      assert.equal(byVersion.get(aliasVersion).status, 'VERIFIED_SEMANTIC_EQUIVALENCE');
      assert.equal(byVersion.get(otherVersion).status, 'UNKNOWN');
      assert.equal(byVersion.get(otherVersion).reason, `${collision}_claims_reviewed_alias_mapping`);
      assert.equal(result.version_aliases_verified, 1);
      assert.equal(result.status_counts.VERIFIED_SEMANTIC_EQUIVALENCE, 1);
      assert.equal(result.remote_history_verified, false);
      assert.equal(result.schema_equivalence_verified, false);
      assert.equal(result.remote_application_authorized, false);
      assert.deepEqual(result, reconcileMigrationFingerprints([...remote].reverse(), local, undefined, aliases));
    });
  }
}

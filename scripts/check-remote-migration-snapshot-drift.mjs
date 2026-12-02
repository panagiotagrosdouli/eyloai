import { readFile } from 'node:fs/promises';
import { compareRemoteMigrationSnapshots } from './integration/remote-migration-snapshot-drift.mjs';

// Both inputs must be exported, reviewed JSON snapshots. No network or database access.
if (process.argv.length !== 4) {
  console.error('Usage: node scripts/check-remote-migration-snapshot-drift.mjs expected.json observed.json');
  process.exitCode = 2;
} else {
  try {
    const [expected, observed] = await Promise.all(process.argv.slice(2).map(async (path) => JSON.parse(await readFile(path, 'utf8'))));
    const result = compareRemoteMigrationSnapshots(expected, observed);
    console.log(JSON.stringify(result, null, 2));
    if (!result.unchanged) process.exitCode = 1;
  } catch {
    console.error('Migration snapshot drift comparison failed closed. No database operation was attempted.');
    process.exitCode = 2;
  }
}

// Offline CLI: emits catalog SELECT or evaluates a supplied JSON array.
// No connection, credentials, migration or deployment is initiated.
import { readFile } from 'node:fs/promises';
import { buildPlatformPrivilegeAudit, evaluatePlatformPrivilegeAudit } from './platform-schema-audit.mjs';

try {
  const [mode, input, ...extra] = process.argv.slice(2);
  if (extra.length || !((mode === '--sql' && input === undefined) || (mode === '--evaluate' && input))) throw new Error('Unsupported arguments');
  const inventory = JSON.parse(await readFile(new URL('../docs/integration/product-matrix.json', import.meta.url), 'utf8'));
  if (mode === '--sql') console.log(buildPlatformPrivilegeAudit(inventory));
  else {
    const rows = JSON.parse(await readFile(input, 'utf8'));
    const result = evaluatePlatformPrivilegeAudit(inventory, rows);
    console.log(JSON.stringify(result, null, 2));
    if (!result.metadata_check_passed) process.exitCode = 1;
  }
} catch {
  console.error('Platform privilege audit refused. Use --sql or --evaluate <catalog-json>. No hosted operation authorized.');
  process.exitCode = 1;
}

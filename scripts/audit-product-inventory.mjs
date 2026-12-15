import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { auditProductInventory } from '../src/lib/product-inventory-audit.mjs';
import { extractRouteSourceInventory } from '../src/lib/route-source-inventory.mjs';
import { REQUIRED_PRODUCT_NAMES } from '../src/lib/full-platform-readiness.mjs';

try {
  const matrix = JSON.parse(await readFile('docs/release/current-product-acceptance-matrix.json', 'utf8'));
  const routes = extractRouteSourceInventory(await readFile('src/App.jsx', 'utf8'));
  const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const result = auditProductInventory(matrix, routes, tracked, REQUIRED_PRODUCT_NAMES);
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  console.log(JSON.stringify({ checked_commit: commit, matrix_source_commit: matrix.source_commit, ...result }, null, 2));
  process.exitCode = result.decision === 'INVENTORY_MAPPED' ? 0 : 1;
} catch {
  console.error('Product inventory could not be verified. No functional acceptance or release is authorized.');
  process.exitCode = 1;
}

import { readFile, writeFile } from 'node:fs/promises';
import { validateProductInventory } from './validate-product-inventory.mjs';

const matrix = JSON.parse(await readFile('docs/release/current-product-acceptance-matrix.json', 'utf8'));
validateProductInventory(matrix.products);
const lines = [
  '# EYLO 77-product verification',
  '',
  '> Structural report generated from the canonical acceptance matrix. This is not hosted or production acceptance.',
  '',
  '| ID | Product | Implementation status | Acceptance | Routes | Source files | Automated tests |',
  '|---:|---|---|---|---:|---:|---:|',
];

for (const product of matrix.products) {
  const sourceExisting = product.source_files.length;
  const testExisting = product.automated_test_files.length;
  lines.push(`| ${product.id} | ${product.name} | ${product.implementation_status || 'Unknown'} | ${product.acceptance || 'NOT_RUN'} | ${(product.declared_routes || []).length} | ${sourceExisting}/${(product.source_files || []).length} | ${testExisting}/${(product.automated_test_files || []).length} |`);
}

lines.push('', '## Coverage summary', '');
const statuses = Object.groupBy ? Object.groupBy(matrix.products, product => product.implementation_status || 'Unknown') : {};
for (const [status, products] of Object.entries(statuses)) lines.push(`- ${status}: ${products.length}`);
lines.push(`- Acceptance NOT_RUN: ${matrix.products.filter(product => product.acceptance === 'NOT_RUN').length}`);
lines.push(`- Acceptance other: ${matrix.products.filter(product => product.acceptance !== 'NOT_RUN').length}`);
lines.push('', '## Scope limits', '', '- Route rendering is not functional acceptance.', '- Passing unit tests are not hosted or two-account evidence.', '- Browser, database, provider, staging and production gates require separate executable evidence.');

const report = lines.join('\n') + '\n';
const output = 'EYLO-77-PRODUCT-VERIFICATION.md';
if (process.argv.includes('--check')) {
  if ((await readFile(output, 'utf8')).replace(/\r\n/g, '\n') !== report) {
    throw new Error('Product verification report is stale. Regenerate it before checking again.');
  }
  console.log('77 registry entries and referenced files checked. Hosted acceptance remains separate.');
} else {
  await writeFile(output, report);
}

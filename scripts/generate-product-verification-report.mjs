import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const matrix = JSON.parse(await readFile('docs/release/current-product-acceptance-matrix.json', 'utf8'));
const lines = [
  '# EYLO 77-product verification',
  '',
  '> Structural report generated from the canonical acceptance matrix. This is not hosted or production acceptance.',
  '',
  '| ID | Product | Implementation status | Acceptance | Routes | Source files | Automated tests |',
  '|---:|---|---|---|---:|---:|---:|',
];

for (const product of matrix.products) {
  const sourceExisting = (product.source_files || []).filter(path => existsSync(path)).length;
  const testExisting = (product.automated_test_files || []).filter(path => existsSync(path)).length;
  lines.push(`| ${product.id} | ${product.name} | ${product.implementation_status || 'Unknown'} | ${product.acceptance || 'NOT_RUN'} | ${(product.declared_routes || []).length} | ${sourceExisting}/${(product.source_files || []).length} | ${testExisting}/${(product.automated_test_files || []).length} |`);
}

lines.push('', '## Coverage summary', '');
const statuses = Object.groupBy ? Object.groupBy(matrix.products, product => product.implementation_status || 'Unknown') : {};
for (const [status, products] of Object.entries(statuses)) lines.push(`- ${status}: ${products.length}`);
lines.push(`- Acceptance NOT_RUN: ${matrix.products.filter(product => product.acceptance === 'NOT_RUN').length}`);
lines.push(`- Acceptance other: ${matrix.products.filter(product => product.acceptance !== 'NOT_RUN').length}`);
lines.push('', '## Scope limits', '', '- Route rendering is not functional acceptance.', '- Passing unit tests are not hosted or two-account evidence.', '- Browser, database, provider, staging and production gates require separate executable evidence.');

await writeFile('EYLO-77-PRODUCT-VERIFICATION.md', lines.join('\n') + '\n');

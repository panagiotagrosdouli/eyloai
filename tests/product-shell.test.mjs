import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('authenticated product families use the shared EYLO product shell', () => {
  const shell = read('components/products/ToolPageHeader.jsx');
  assert.match(shell, /Private workspace/);
  assert.match(shell, /category/);
  assert.match(shell, /backHref/);
  for (const file of [
    'components/products/PersonalTools.jsx',
    'components/projects/ProjectDocumentWorkspace.jsx',
    'pages/ProductTools.jsx',
    'pages/CollaborationTools.jsx',
  ]) {
    assert.match(read(file), /ToolPageHeader/);
  }
});

test('workbench headers expose product-specific metadata instead of generic copy', () => {
  const workbench = read('pages/ProductWorkbench.jsx');
  assert.match(workbench, /PRODUCT_TOOLS/);
  assert.match(workbench, /metadata\?\.description/);
  assert.match(workbench, /category="Research workflow"/);
});

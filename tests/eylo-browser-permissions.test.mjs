import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('development browser extension retains least-privilege manifest', async () => {
  const path = new URL('../extensions/eylo-browser/manifest.json', import.meta.url);
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['activeTab']);
  for (const key of ['host_permissions', 'optional_host_permissions', 'optional_permissions', 'background', 'content_scripts', 'externally_connectable']) assert.equal(Object.hasOwn(manifest, key), false);
  assert.equal(manifest.action.default_popup, 'popup.html');
});

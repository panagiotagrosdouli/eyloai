import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/pages/OfflineWorkspace.jsx', import.meta.url), 'utf8');
test('offline workspace resets private state on account changes without clearing the initial snapshot selection in a mount effect', () => {
  assert.match(source, /<OwnedOfflineWorkspace key=\{auth\.user\?\.id \|\| "offline-local"\}/);
  assert.match(source, /useState\(\(\) => keys.length === 1 \? keys\[0\] : ""\)/);
  assert.doesNotMatch(source, /setSelected\(""\);\s*\}, \[user\?\.id\]\)/);
  assert.match(source, /selected !== OFFLINE_PREFIX \+ saved.owner_id/);
});
test('locking or leaving the offline workspace invalidates outstanding decryption', () => {
  assert.match(source, /if \(operationRef.current\) return;/);
  assert.match(source, /operationRef.current = null;\s*setBusy\(false\);\s*setSnapshot\(null\)/);
  assert.match(source, /const decrypted = await decryptOfflineSnapshot\(saved, passphrase\);\s*if \(!isCurrent\(\)\) return;\s*setSnapshot\(decrypted\)/);
  assert.match(source, /onClick=\{cancelOperation\}/);
  assert.match(source, /useEffect\(\(\) => \(\) => \{ operationRef.current = null; \}, \[\]\)/);
});

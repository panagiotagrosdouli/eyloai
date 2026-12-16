import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const script = fileURLToPath(new URL('../scripts/check-local-imports.mjs', import.meta.url));
function fixture(t, specifier, files = [], directories = []) {
  const root = mkdtempSync(path.join(tmpdir(), 'eylo-imports-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'src'));
  writeFileSync(path.join(root, 'src/entry.js'), `import '${specifier}';\n`);
  for (const name of directories) mkdirSync(path.join(root, 'src', name), { recursive: true });
  for (const name of files) {
    const file = path.join(root, 'src', name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, '');
  }
  const result = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' });
  assert.ifError(result.error);
  return result;
}

test('extensionless mjs and mts imports resolve', t => {
  for (const ext of ['mjs', 'mts']) assert.equal(fixture(t, './helper', [`helper.${ext}`]).status, 0);
});
test('directory index mjs resolves', t => {
  assert.equal(fixture(t, '@/helper', ['helper/index.mjs']).status, 0);
});
test('directory without entry point fails', t => {
  const result = fixture(t, './helper', [], ['helper']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing local imports \(1\)/);
});
test('non-directory intermediate path reports missing import', t => {
  const result = fixture(t, './helper/child', ['helper']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing local imports \(1\)/);
});
test('explicit assets and existing js resolution remain valid', t => {
  assert.equal(fixture(t, './style.css', ['style.css']).status, 0);
  assert.equal(fixture(t, './helper', ['helper.js']).status, 0);
});
test('missing alias import still fails and reports target', t => {
  const result = fixture(t, '@/missing');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /src\/entry\.js -> @\/missing/);
});

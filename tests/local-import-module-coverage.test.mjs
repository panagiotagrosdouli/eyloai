import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const checker = fileURLToPath(new URL('../scripts/check-local-imports.mjs', import.meta.url));
for (const extension of ['mjs', 'mts']) {
  test(`local import checker detects missing imports in .${extension}`, async () => {
    const root = await mkdtemp(join(tmpdir(), 'eylo-import-check-'));
    try {
      await mkdir(join(root, 'src'));
      await writeFile(join(root, 'src', `entry.${extension}`), "import './missing.mjs';\n");
      const failed = spawnSync(process.execPath, [checker], { cwd: root, encoding: 'utf8' });
      assert.equal(failed.status, 1, failed.stderr);
      assert.match(failed.stderr, /Missing local imports/);
      await writeFile(join(root, 'src', 'missing.mjs'), 'export {};\n');
      const passed = spawnSync(process.execPath, [checker], { cwd: root, encoding: 'utf8' });
      assert.equal(passed.status, 0, passed.stderr);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
}

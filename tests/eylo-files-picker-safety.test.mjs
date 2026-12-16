import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/pages/EyloFiles.jsx', import.meta.url), 'utf8');
test('each picker opening explicitly resets or selects the intended file version target', () => {
  assert.match(source, /function chooseUpload\(fileId = null\)/);
  assert.match(source, /pendingFileRef\.current = fileId/);
  assert.match(source, /onClick=\{\(\) => chooseUpload\(\)\}/);
  assert.match(source, /onClick=\{\(\) => chooseUpload\(file.id\)\}/);
  assert.match(source, /const fileId = pendingFileRef.current;\s*pendingFileRef.current = null;/);
});
test('file operations are mutually exclusive before awaiting storage', () => {
  for (const name of ['saveUpload','downloadVersion','updateFile','removeFile']) {
    const start = source.indexOf('async function '+name+'(');
    const block = source.slice(start, source.indexOf('\n  }', start));
    assert.match(block, /if \(operationRef.current\) return;\s*operationRef.current = true;/);
    assert.match(block, /finally \{[\s\S]*?operationRef.current = false;/);
  }
});

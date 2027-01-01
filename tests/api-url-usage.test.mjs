import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

// GitHub Pages has no /api functions. A bare path works on Vercel and fails there.
test('browser code resolves every EYLO API path through apiUrl', () => {
  const bare = readdirSync('src', { recursive: true })
    .map(String)
    .filter(file => /\.(?:js|jsx|mjs)$/.test(file))
    .filter(file => /\bfetch\(\s*['"`]\/api\//.test(readFileSync(`src/${file}`, 'utf8')));
  assert.deepEqual(bare, []);
});

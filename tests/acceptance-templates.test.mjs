import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadEnvironmentManifest } from '../server/environment-manifest.mjs';

test('preview and private runner templates contain classified placeholders only, never consent', async () => {
  const { variables } = await loadEnvironmentManifest();
  for (const scope of ['preview', 'acceptance']) {
    const file = readFileSync(new URL('../config/' + scope + '.env.example', import.meta.url), 'utf8');
    const seen = new Set();
    for (const raw of file.trim().split(/\r?\n/)) {
      if (!raw || (raw.startsWith('#') && !raw.includes('='))) continue;
      const match = raw.match(/^(?:# )?([A-Z_0-9]+)=<[a-z0-9-]+>$/);
      assert.ok(match, 'Expected a placeholder assignment');
      const name = match[1];
      assert.ok(variables.some(v => v.name === name), name);
      assert.ok(!seen.has(name), name);
      seen.add(name);
      assert.doesNotMatch(name, /MUTATION|ALLOW_|BILLING_TEST_ENABLED/);
      if (scope === 'preview') assert.doesNotMatch(name, /E2E|PASSWORD|STAGING_TEST/);
      else assert.doesNotMatch(name, /SECRET|SERVICE_ROLE|API_KEY/);
    }
    assert.ok(seen.has('EYLO_STAGING_CONFIRMED_REF'));
  }
});

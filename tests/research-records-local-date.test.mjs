import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

test('new records default to the local calendar date, not the UTC date', () => {
  const script = `
    const RealDate = Date;
    globalThis.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : ['2026-12-31T22:30:00Z'])); } };
    const { createResearchRecord } = await import('./src/lib/research-records.mjs');
    console.log(JSON.stringify(createResearchRecord('publications')));`;
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, TZ: 'Europe/Athens' }, encoding: 'utf8' });
  assert.match(out, /2027-01-01/);
  assert.doesNotMatch(out, /2026-12-31/);
});

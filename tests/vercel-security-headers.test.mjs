import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));

test('staging and production restrict framing, plugins and base URLs while retaining OAuth popups', () => {
  const staging = JSON.parse(readFileSync(new URL('../vercel.staging.json', import.meta.url), 'utf8'));
  assert.deepEqual(staging.headers, config.headers);
  const headers = Object.fromEntries(config.headers[0].headers.map(({ key, value }) => [key, value]));
  assert.deepEqual(headers['Content-Security-Policy'].split('; '), ["base-uri 'self'", "object-src 'none'", "frame-ancestors 'none'"]);
  assert.equal(headers['Cross-Origin-Opener-Policy'], 'same-origin-allow-popups');
});

test('Vercel applies baseline transport, content, framing, referrer and feature headers site-wide', () => {
  const rule = config.headers?.find(item => item.source === '/(.*)');
  assert.ok(rule, 'all routes, including API rewrites, need the shared response header rule');
  const headers = Object.fromEntries(rule.headers.map(({ key, value }) => [key.toLowerCase(), value]));
  assert.match(headers['strict-transport-security'], /max-age=31536000/);
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.equal(headers['x-frame-options'], 'DENY');
  assert.equal(headers['referrer-policy'], 'strict-origin-when-cross-origin');
  assert.match(headers['permissions-policy'], /camera=\(self\)/);
  assert.match(headers['permissions-policy'], /microphone=\(self\)/);
  assert.match(headers['permissions-policy'], /geolocation=\(\)/);
});

#!/usr/bin/env node
// Lightweight public smoke checks. This is not a substitute for authenticated QA.
const raw = process.argv[2] || process.env.EYLO_SMOKE_URL;
if (!raw) {
  console.error('Usage: node scripts/smoke-public.mjs https://your-reviewed-preview.example');
  process.exit(2);
}
let base;
try {
  base = new URL(raw);
  const isLocal = ['localhost', '127.0.0.1'].includes(base.hostname);
  if (base.username || base.password || base.search || base.hash ||
      (base.protocol !== 'https:' && !(isLocal && base.protocol === 'http:'))) {
    throw new Error('Use an HTTPS origin (HTTP allowed for localhost only), without credentials or query parameters');
  }
  base = new URL(base.origin);
} catch (err) {
  console.error('Invalid smoke target:', err.message);
  process.exit(2);
}

const expectedSha = process.env.EYLO_EXPECTED_GIT_SHA?.toLowerCase();
if (expectedSha && !/^[a-f0-9]{40}$/.test(expectedSha)) {
  console.error('EYLO_EXPECTED_GIT_SHA must be a 40-character commit SHA');
  process.exit(2);
}

const checks = [
  { path: '/', type: 'html', label: 'Landing HTML' },
  { path: '/release.json', type: 'json', label: 'Release manifest' },
  { path: '/robots.txt', type: 'text', label: 'Robots policy' },
  // These routes must be reachable on a fresh, unauthenticated browser request.
  // An SPA fallback is expected; these checks do not claim client-side auth works.
  { path: '/discover', type: 'html', label: 'Public discovery route' },
  { path: '/academics', type: 'html', label: 'Academic resources' },
  { path: '/account-deletion', type: 'html', label: 'Account deletion information' },
  { path: '/auth/callback', type: 'html', label: 'Auth callback' },
  { path: '/careers', type: 'html', label: 'Careers' },
  { path: '/company', type: 'html', label: 'Company' },
  { path: '/company/what-we-do', type: 'html', label: 'Company detail' },
  { path: '/contact', type: 'html', label: 'Contact' },
  { path: '/find-phd', type: 'html', label: 'PhD discovery' },
  { path: '/find-researchers', type: 'html', label: 'Researcher discovery' },
  { path: '/offline', type: 'html', label: 'Offline workspace entry' },
  { path: '/plans', type: 'html', label: 'Plans' },
  { path: '/reset-password', type: 'html', label: 'Password reset' },
  { path: '/search', type: 'html', label: 'Search entry' },
  { path: '/start', type: 'html', label: 'Getting started' },
  { path: '/login', type: 'html', label: 'Login route' },
  { path: '/register', type: 'html', label: 'Registration route' },
  { path: '/forgot-password', type: 'html', label: 'Recovery route' },
  { path: '/api/capabilities', type: 'capabilities', label: 'Server capability endpoint' },
];

if (expectedSha) {
  checks.push({ path: '/api/deployment-status', type: 'provenance', label: 'Server deployment commit' });
}

let failed = false;
for (const check of checks) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const url = new URL(check.path, base);
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'manual',
      headers: { Accept: ['json', 'capabilities', 'provenance'].includes(check.type) ? 'application/json' : '*/*' },
    });
    if (response.status !== 200) throw new Error(`HTTP ${response.status} (expected 200)`);
    const body = await response.text();
    if (!body.trim()) throw new Error('Empty response');
    if (check.type === 'html' && (!/<html[\s>]/i.test(body) || !/<div[^>]+id=["']root["']/i.test(body))) {
      throw new Error('Not the expected React application HTML');
    }
    if (check.type === 'capabilities') {
      const data = JSON.parse(body);
      for (const key of ['ai', 'contact', 'billing', 'scheduled_monitoring', 'institution_analytics']) {
        if (typeof data[key] !== 'boolean') throw new Error(`Missing or invalid boolean capability: ${key}`);
      }
      // The public endpoint must expose availability flags, not credentials.
      const allowed = new Set(['ai', 'contact', 'billing', 'scheduled_monitoring', 'institution_analytics']);
      if (Object.keys(data).some(key => !allowed.has(key))) {
        throw new Error('Unexpected capability response field');
      }
    }
    if (check.type === 'json') {
      const data = JSON.parse(body);
      if (typeof data.release !== 'string' || !data.release.trim()) {
        throw new Error('Missing release identifier');
      }
      console.log(`  release: ${data.release}`);
      if (expectedSha && data.git_commit?.toLowerCase() !== expectedSha) {
        throw new Error(`Release manifest does not identify expected commit ${expectedSha}`);
      }
    }
    if (check.type === 'provenance') {
      const data = JSON.parse(body);
      if (data.provenance_verified !== true || data.deployment_sha?.toLowerCase() !== expectedSha) {
        throw new Error(`Server provenance does not identify expected commit ${expectedSha}`);
      }
    }
    console.log(`PASS ${check.label}: ${url.pathname}`);
  } catch (error) {
    failed = true;
    console.error(`FAIL ${check.label}: ${error.message}`);
  } finally {
    clearTimeout(timeout);
  }
}
console.log('NOTE: These checks do NOT test auth, RLS, AI accuracy, billing or live data integrity.');
process.exitCode = failed ? 1 : 0;

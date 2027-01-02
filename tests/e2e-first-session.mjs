// A new person's path in a real browser: search, pick papers, sign up, find them
// in a new tab, save them to a project, follow a topic, and see news on return.
// Synthetic in-memory data only; no hosted Supabase, email or provider is used.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const probe = createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const { port } = probe.address();
await new Promise(resolve => probe.close(resolve));
const out = await mkdtemp(path.join(tmpdir(), 'eylo-first-session-'));
const host = `http://127.0.0.1:${port}`;
const sb = 'https://eylo-first-fixture.supabase.co';
const shots = process.env.EYLO_E2E_ARTIFACT_DIR;
const user = { id: '00000000-0000-4000-8000-000000000001', email: 'new@example.org', aud: 'authenticated', role: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: {} };
const viteCli = path.resolve('node_modules/vite/bin/vite.js');
const tables = {};
const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
const json = (route, value, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(value) });
const work = (id, title) => ({
  id: `https://openalex.org/${id}`, title, publication_year: 2025, cited_by_count: 4, type: 'article',
  authorships: [{ author: { id: 'https://openalex.org/A1', display_name: 'Fixture Author' } }],
  abstract_inverted_index: { Sleep: [0], memory: [1], consolidation: [2] },
});

const env = { ...process.env, VITE_SUPABASE_URL: sb, VITE_SUPABASE_ANON_KEY: 'first-public-fixture' };
const build = spawn(process.execPath, [viteCli, 'build', '--outDir', out], { env, stdio: 'ignore' });
assert.equal((await once(build, 'exit'))[0], 0, 'fixture build');
const server = spawn(process.execPath, [viteCli, 'preview', '--outDir', out, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { env, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(host)).ok) break; } catch { /* server still starting */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', locale: 'en-US' });
  context.setDefaultTimeout(15000);
  const errors = [];
  context.on('page', opened => opened.on('pageerror', error => errors.push(error.message)));
  await context.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/capabilities') return json(route, { ai: false, billing: true, contact: false, institution_analytics: false, scheduled_monitoring: true });
    if (url.pathname === '/api/billing') return json(route, { plan: 'free', subscription_status: 'free', renewal_at: '', billing_configured: true, can_manage_subscription: false, checkout_blocked: false, limits: { ai_actions: 15, projects: null, scheduled_monitoring: false } });
    if (url.pathname === '/api/discovery' && url.searchParams.get('provider') === 'openalex_works') {
      return json(route, { results: [work('W1', 'Sleep and memory consolidation one'), work('W2', 'Sleep and memory consolidation two'), work('W3', 'Sleep and memory consolidation three')] });
    }
    return json(route, { error: 'fixture' }, 503);
  });
  await context.route(`${sb}/**`, route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname.includes('/auth/v1/token')) return json(route, { access_token: 'fixture-access', refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user });
    if (url.pathname.includes('/auth/v1/user')) return json(route, user);
    const table = url.pathname.split('/').at(-1);
    const rows = tables[table] ||= [];
    const single = request.headers().accept?.includes('vnd.pgrst.object');
    const id = url.searchParams.get('id')?.replace('eq.', '');
    let found = rows.filter(row => !id || row.id === id);
    if (request.method() === 'POST') {
      const body = request.postDataJSON();
      const now = new Date().toISOString();
      found = [body].flat().map(item => ({ id: crypto.randomUUID(), user_id: user.id, created_date: now, updated_date: now, ...item }));
      rows.push(...found);
    } else if (request.method() === 'PATCH') {
      const { data, ...rest } = request.postDataJSON();
      found.forEach(row => Object.assign(row, rest, { data: { ...row.data, ...data }, updated_date: new Date().toISOString() }));
    } else if (table === 'saved_papers' && [...url.searchParams.keys()].some(key => key.includes('source_id') || key.includes('doi'))) {
      found = [];
    }
    return json(route, single ? found[0] ?? null : found, request.method() === 'POST' ? 201 : 200);
  });
  const capture = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: name.endsWith('return') }); };
  const fits = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  // 1. A visitor searches and picks two papers.
  const visitor = await context.newPage();
  await visitor.goto(`${host}/discover?q=sleep%20and%20memory`);
  const pick = visitor.getByRole('button', { name: 'Save paper', exact: true });
  await pick.first().waitFor();
  assert.equal(await visitor.getByText('papers picked').count(), 0);
  await pick.first().click();
  await pick.first().click();
  await visitor.getByText('2 papers picked').waitFor();
  assert.ok(await fits(visitor), 'picked papers bar fits a phone');
  await capture(visitor, 'first-1-picked');
  assert.equal(await visitor.evaluate(() => localStorage.getItem('eylo:guest-handoff:v1')), null, 'nothing is kept before they ask');
  await visitor.getByRole('link', { name: 'Keep them with a free account' }).click();
  await visitor.waitForURL(url => url.pathname === '/register');

  // 2. The confirmation email opens a new tab; signing in there finds the papers.
  const page = await context.newPage();
  await page.goto(`${host}/login?from=%2Fhome`);
  await page.getByLabel('Email address').fill(user.email);
  await page.getByLabel('Password').fill('Fixture-password-123');
  await page.getByRole('button', { name: 'Continue with password' }).click();
  await page.getByRole('heading', { name: 'Keep the papers you picked' }).waitFor();
  assert.equal((tables.projects || []).length, 0, 'nothing is saved before they agree');
  assert.ok(await fits(page), 'offer fits a phone');
  assert.ok((await page.getByRole('button', { name: 'Save to a project' }).boundingBox()).y < 760, 'the offer is on the first screen');
  await capture(page, 'first-2-offer');
  await page.getByRole('button', { name: 'Save to a project' }).click();
  await page.getByRole('heading', { name: 'Your papers are in your first project.' }).waitFor();
  assert.equal(tables.projects.length, 1);
  assert.equal(tables.saved_papers.length, 2);
  assert.ok(tables.saved_papers.every(row => row.data.project_id === tables.projects[0].id));
  assert.equal(await page.evaluate(() => localStorage.getItem('eylo:guest-handoff:v1')), null);

  // 3. Home offers to follow the last search; the free plan follows one topic.
  tables.search_history = [{ id: crypto.randomUUID(), user_id: user.id, data: { query: 'sleep and memory' }, created_date: new Date().toISOString(), updated_date: new Date().toISOString() }];
  await page.goto(`${host}/home`);
  await page.getByRole('button', { name: 'Follow this topic' }).click();
  await page.getByText('EYLO looks once a day. What it finds will appear here.').waitFor();
  await assert.doesNotReject(async () => { for (let i = 0; i < 50 && !tables.watchlists?.length; i++) await page.waitForTimeout(100); assert.equal(tables.watchlists.length, 1); });

  // 4. They come back after the daily check.
  tables.monitoring_discoveries = [{ id: crypto.randomUUID(), user_id: user.id, created_date: new Date().toISOString(), updated_date: new Date().toISOString(),
    data: { type: 'paper', title: 'A new synthetic sleep paper', year: 2027, watchlistId: tables.watchlists[0].id, watchQuery: 'sleep and memory', detectedAt: new Date(Date.now() - 60_000).toISOString(), sourceUrl: 'https://example.org/new', dismissed: false } }];
  await page.goto(`${host}/home`);
  const news = page.getByRole('link', { name: /A new synthetic sleep paper/ });
  await news.waitFor();
  assert.equal(await news.getAttribute('href'), 'https://example.org/new');
  assert.ok(await fits(page), 'followed topics fit a phone');
  await page.getByRole('heading', { name: 'New on topics you follow' }).scrollIntoViewIfNeeded();
  await capture(page, 'first-3-return');

  // A second topic explains the limit instead of failing quietly.
  await page.goto(`${host}/home?q=protein%20folding`);
  await page.getByRole('button', { name: 'Follow this topic' }).click();
  await page.getByText('The free plan follows one topic at a time.').waitFor();
  await page.getByRole('button', { name: 'Follow this one instead' }).click();
  await page.getByText('Following this topic').waitFor();
  await page.goto(`${host}/home`);
  await page.getByRole('button', { name: 'Stop following protein folding' }).click();
  await page.getByRole('heading', { name: 'New on topics you follow' }).waitFor({ state: 'detached' });

  assert.deepEqual(errors, [], 'no page errors');
  console.log('PASS fixture: picked papers survive sign-up in a new tab, become a project, and a followed topic brings news back to Home. Synthetic data; no hosted service.');
} finally {
  await browser?.close();
  server.kill();
  await rm(out, { recursive: true, force: true });
}

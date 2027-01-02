// A signed-in EYLO page in a real browser, with the account service replaced by
// in-memory rows. Nothing leaves this machine.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { chromium } from 'playwright';
import { viteCli } from './vite-cli.mjs';

const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
export const json = (route, value, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(value) });
export const testUser = { id: '00000000-0000-4000-8000-000000000001', email: 'fixture@example.org', aud: 'authenticated', role: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: {} };
export const entityRow = (id, data) => ({ id, user_id: testUser.id, data, created_date: '2026-12-16T00:00:00Z', updated_date: '2026-12-16T00:00:00Z' });

export async function withEylo(name, run) {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address();
  await new Promise(resolve => probe.close(resolve));
  const host = `http://127.0.0.1:${port}`, backend = `https://eylo-${name}-fixture.supabase.co`;
  const server = spawn(process.execPath, [viteCli, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { env: { ...process.env, VITE_SUPABASE_URL: backend, VITE_SUPABASE_ANON_KEY: 'public-fixture' }, stdio: 'ignore' });
  const stop = () => server.kill();
  process.once('exit', stop);
  let browser;
  try {
    for (let attempt = 0; ; attempt += 1) {
      try { if ((await fetch(host)).ok) break; } catch { /* starting */ }
      if (attempt === 200 || server.exitCode !== null) throw new Error('Fixture server did not start');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
    /** @param {{width?: number, tables?: Record<string, any[]>, eyra?: Function, discovery?: Function, locale?: string, user?: object, handle?: Function}} options */
    const signIn = async ({ width = 1440, tables = {}, eyra, discovery, locale, user, handle } = {}) => {
      const account = { ...testUser, ...user };
      const context = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true });
      const page = await context.newPage();
      page.setDefaultTimeout(20_000);
      const errors = [], writes = [];
      page.on('pageerror', error => errors.push(error.message));
      await context.route('**/api/capabilities', route => json(route, { ai: true, billing: false }));
      await context.route('**/api/eyra', route => {
        if (!eyra) return json(route, { error: 'Unavailable' }, 503);
        const body = route.request().postDataJSON(), answer = eyra(body);
        return json(route, body.response_json_schema ? { text: JSON.stringify(answer), data: answer } : { text: answer });
      });
      await context.route('**/api/discovery?**', route => json(route, discovery ? discovery(new URL(route.request().url()).searchParams) : {}));
      await context.route(`${backend}/**`, route => {
        const request = route.request(), url = new URL(request.url());
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        if (url.pathname.endsWith('/token')) return json(route, { user: account, access_token: 'fixture-access', refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600 });
        if (url.pathname.endsWith('/user')) return json(route, account);
        const table = url.pathname.split('/').at(-1), rows = tables[table] ||= [];
        const wantsOne = request.headers().accept?.includes('vnd.pgrst.object');
        // Returning false from `handle` falls back to the in-memory rows.
        if (handle) { const handled = handle(route, { url, method: request.method(), body: request.postDataJSON?.() ?? null, wantsOne }); if (handled !== false) return handled; }
        if (request.method() === 'POST') {
          let sent = {}; try { sent = request.postDataJSON(); } catch { /* a file upload */ }
          const body = sent, item = { ...entityRow(crypto.randomUUID(), {}), ...(Array.isArray(body) ? body[0] : body) };
          rows.push(item); writes.push({ method: 'POST', table, item });
          return json(route, wantsOne ? item : [item], 201);
        }
        const wanted = url.searchParams.get('data')?.startsWith('cs.') ? JSON.parse(url.searchParams.get('data').slice(3)) : {};
        const matches = rows.filter(item => [...url.searchParams].every(([key, value]) => !value.startsWith('eq.') || String(item[key]) === value.slice(3)) && Object.entries(wanted).every(([key, value]) => item.data?.[key] === value));
        if (request.method() === 'PATCH') { matches.forEach(item => Object.assign(item, request.postDataJSON())); writes.push({ method: 'PATCH', table, item: request.postDataJSON() }); }
        if (request.method() === 'DELETE') { tables[table] = rows.filter(item => !matches.includes(item)); writes.push({ method: 'DELETE', table }); }
        return json(route, wantsOne ? matches[0] : matches);
      });
      await page.goto(`${host}/login`);
      await page.getByLabel('Email address').fill(account.email);
      await page.getByLabel('Password').fill('Synthetic-fixture-password');
      await page.getByRole('button', { name: 'Continue with password' }).click();
      await page.waitForURL(url => !url.pathname.includes('/login'));
      if (locale) await page.evaluate(language => localStorage.setItem('eylo_prefs', JSON.stringify({ language })), locale);
      return { context, page, errors, writes };
    };
    await run({ host, signIn });
  } finally { await browser?.close(); server.kill(); }
}

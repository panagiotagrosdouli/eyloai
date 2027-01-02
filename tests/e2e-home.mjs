// Signed-in home and shell in a real browser with synthetic, in-memory data.
// No hosted Supabase, RLS or AI provider is exercised here.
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
const out = await mkdtemp(path.join(tmpdir(), 'eylo-home-build-'));
const host = `http://127.0.0.1:${port}`;
const sb = 'https://eylo-home-fixture.supabase.co';
const shots = process.env.EYLO_E2E_ARTIFACT_DIR;
const user = { id: '00000000-0000-4000-8000-000000000001', email: 'home@example.org', aud: 'authenticated', role: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: {} };
const viteCli = path.resolve('node_modules/vite/bin/vite.js');

let tables = {};
let failingTable = '';
let aiAvailable = true;
const row = (id, data, date) => ({ id, user_id: user.id, data, created_date: date, updated_date: date, ...data });
const populated = () => ({
  saved_papers: [row('10000000-0000-4000-8000-000000000001', { title: 'Synthetic paper on sleep and memory', year: 2024 }, '2026-12-20T10:00:00Z')],
  projects: [row('20000000-0000-4000-8000-000000000001', { title: 'Synthetic memory review', status: 'active', decision_records: [] }, '2026-12-01T10:00:00Z')],
  search_history: [row('30000000-0000-4000-8000-000000000001', { query: 'synthetic consolidation search' }, '2026-12-27T10:00:00Z')],
  life_tasks: [row('40000000-0000-4000-8000-000000000001', { title: 'Synthetic screening task', status: 'todo', due_date: '2099-01-15' }, '2026-12-27T10:00:00Z')],
});

const build = spawn(process.execPath, [viteCli, 'build', '--outDir', out], {
  env: { ...process.env, VITE_SUPABASE_URL: sb, VITE_SUPABASE_ANON_KEY: 'home-public-fixture' }, stdio: 'ignore',
});
assert.equal((await once(build, 'exit'))[0], 0, 'fixture build');
const server = spawn(process.execPath, [viteCli, 'preview', '--outDir', out, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
let browser;

try {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(host)).ok) break; } catch { /* server still starting */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
  const json = (route, value, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(value) });
  await context.route('**/api/capabilities', route => json(route, { ai: aiAvailable, billing: false, contact: false, institution_analytics: false, scheduled_monitoring: false }));
  await context.route('**/api/deployment-status', route => json(route, { deployment_sha: 'fixture', provenance_verified: false }));
  await context.route(`${sb}/**`, route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname.includes('/auth/v1/token')) return json(route, { access_token: 'fixture-access', refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user });
    if (url.pathname.includes('/auth/v1/user')) return json(route, user);
    const table = url.pathname.split('/').at(-1);
    if (table === failingTable) return json(route, { code: 'XX000', message: 'fixture failure' }, 500);
    const rows = request.method() === 'GET' ? tables[table] || [] : [];
    return json(route, request.headers().accept?.includes('vnd.pgrst.object') ? rows[0] ?? null : rows);
  });

  const home = async () => {
    await page.goto(`${host}/home`);
    await page.locator('#home-title').waitFor();
    await page.locator('.home-start, .home-rows').first().waitFor();
  };
  const capture = async name => { if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: true }); };
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const composer = page.locator('#home-research-query');

  await page.goto(`${host}/login`);
  await page.getByLabel('Email address').fill(user.email);
  await page.getByLabel('Password').fill('Fixture-password-123');
  await page.getByRole('button', { name: 'Continue with password' }).click();
  await page.waitForURL(url => url.pathname !== '/login');
  await page.locator('main#main-content').waitFor();

  // First session: guidance, optional examples, nothing presented as saved work.
  await home();
  await page.getByRole('heading', { name: 'Your first research thread' }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Continue your research' }).count(), 0);
  await page.getByRole('button', { name: 'Write my question' }).click();
  assert.equal(await composer.evaluate(element => element === document.activeElement), true);
  await page.getByRole('button', { name: 'Search evidence' }).click();
  assert.equal(await composer.evaluate(node => document.activeElement === node), true, 'an empty search focuses the question box');
  await capture('home-first-session-1440');

  // One navigation on desktop, and every workspace destination is in it.
  const sidebar = page.getByRole('navigation', { name: 'Workspace navigation' });
  for (const name of ['Home', 'Search', 'Projects', 'Library', 'Learn']) {
    assert.equal(await sidebar.getByRole('link', { name, exact: true }).isVisible(), true, name);
  }
  await sidebar.getByRole('button', { name: 'More' }).click();
  for (const name of ['Notes', 'Files', 'Tasks', 'Calendar', 'History', 'All tools', 'Settings', 'Profile']) {
    assert.equal(await sidebar.getByRole('link', { name, exact: true }).isVisible(), true, name);
  }
  await page.keyboard.press('Escape');
  assert.equal(await sidebar.getByRole('link', { name: 'Notes', exact: true }).count(), 0);
  assert.equal(await page.getByRole('navigation', { name: 'Primary workspace navigation' }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Ask EYRA', exact: true }).filter({ visible: true }).count(), 1);
  assert.equal(await page.getByRole('main').count() >= 1, true);
  assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1);

  // Shift+Enter adds a line; Enter submits.
  await composer.fill('first line');
  await composer.press('Shift+Enter');
  assert.equal(await composer.inputValue(), 'first line\n');
  await composer.press('Enter');
  await composer.waitFor({ state: 'detached' });

  // Each mode goes where it says it goes.
  await home();
  await page.getByRole('radio', { name: 'Compare studies' }).check({ force: true });
  await page.getByRole('button', { name: 'Open review workspace' }).click();
  await page.waitForURL(`${host}/literature-review`);
  await page.getByRole('navigation', { name: 'Research thread' }).locator('[aria-current="step"]', { hasText: 'Verification' }).waitFor();
  await home();
  await composer.fill('Synthetic project question');
  await page.getByRole('radio', { name: 'Start a project' }).check({ force: true });
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.waitForURL(`${host}/projects`);
  await page.locator('input[value="Synthetic project question"]').waitFor();
  await home();
  await page.getByRole('radio', { name: 'Learn a topic' }).check({ force: true });
  await page.getByRole('button', { name: 'Explain with sources' }).click();
  await page.waitForURL(`${host}/learn`);

  // Keyboard users can change mode with arrow keys and see focus.
  await home();
  await page.getByRole('radio', { name: 'Find evidence' }).focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.getByRole('radio', { name: 'Compare studies' }).isChecked(), true);
  assert.notEqual(await page.locator('.home-modes input:focus-visible + span').evaluate(element => getComputedStyle(element).outlineStyle), 'none');

  // Populated: newest first, correct destinations, real counts.
  tables = populated();
  await home();
  const rows = page.locator('.home-continue .home-rows a');
  assert.deepEqual(await rows.locator('.calm-title').allInnerTexts(), ['synthetic consolidation search', 'Synthetic paper on sleep and memory', 'Synthetic memory review']);
  assert.deepEqual(await rows.evaluateAll(links => links.map(link => link.getAttribute('href'))), [
    '/home?q=synthetic%20consolidation%20search',
    '/library?focus=10000000-0000-4000-8000-000000000001',
    '/projects/20000000-0000-4000-8000-000000000001',
  ]);
  const thread = page.locator('.home-thread');
  for (const text of ['1 saved paper', '1 active project', '1 open task', '1 recent search']) await thread.getByText(text).waitFor();
  await page.locator('.home-project-go', { hasText: 'Write your question' }).waitFor();
  await capture('home-populated-1440');

  for (const [name, href] of [['Searches', '/history'], ['Library', '/library'], ['Projects', '/projects'], ['Tasks', '/life'], ['All tools', '/tools']]) {
    await home();
    await page.getByRole('navigation', { name: 'Quick workspace actions' }).getByRole('link', { name: new RegExp('^' + name) }).click();
    await page.waitForURL(`${host}${href}`);
    await page.locator('main#main-content h1').first().waitFor();
  }
  for (const [href, name] of [['/library', 'library'], ['/projects', 'projects'], ['/projects/20000000-0000-4000-8000-000000000001', 'project-detail'], ['/tools', 'tools'], ['/settings', 'settings']]) {
    await page.goto(host + href);
    await page.locator('main#main-content h1, main#main-content input').first().waitFor();
    await page.waitForTimeout(400);
    assert.ok(await overflow() <= 0, `${href} overflows`);
    await capture(`${name}-1440`);
  }

  // Sources desk: read a saved source, judge it, keep a note.
  const linked = populated();
  linked.saved_papers = [
    row('10000000-0000-4000-8000-000000000001', { title: 'Synthetic paper on sleep and memory', authors: 'Fixture Author', year: 2024, project_id: '20000000-0000-4000-8000-000000000001', summary: 'Synthetic abstract used only by this test. It describes no real study.', url: 'https://example.org/one' }, '2026-12-20T10:00:00Z'),
    row('10000000-0000-4000-8000-000000000002', { title: 'Synthetic follow-up on school start times', authors: 'Second Fixture', year: 2023, project_id: '20000000-0000-4000-8000-000000000001', summary: 'Second synthetic abstract.' }, '2026-12-19T10:00:00Z'),
  ];
  linked.projects = [row('20000000-0000-4000-8000-000000000001', { title: 'Synthetic memory review', status: 'active', goal: 'Synthetic question', decision_records: [], evidence_matrix: { annotations: { '10000000-0000-4000-8000-000000000002': { stance: 'challenges' } } } }, '2026-12-01T10:00:00Z')];
  tables = linked;
  await home();
  await page.locator('.home-project-go', { hasText: 'Continue checking sources' }).waitFor();
  await capture('home-project-1440');
  await page.goto(host + '/projects/20000000-0000-4000-8000-000000000001?tab=sources');
  await page.locator('.src-desk, .src-empty').waitFor();
  assert.ok(await overflow() <= 0, 'sources overflows');
  await capture('sources-1440');
  if (shots) await page.screenshot({ path: path.join(shots, 'sources-first-screen.png') });
  await page.getByText('1 of 2 checked').waitFor();
  assert.equal(await page.getByRole('link', { name: 'Open original' }).getAttribute('href'), 'https://example.org/one');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await overflow() <= 0, 'sources overflows on a phone');
  await capture('sources-390');
  await page.setViewportSize({ width: 1440, height: 900 });
  tables = populated();

  // A failed source is named; the rest stays usable.
  failingTable = 'saved_papers';
  await home();
  await page.getByText('Source unavailable: Saved research.').waitFor();
  await page.locator('.home-continue .home-rows').getByText('Synthetic memory review').waitFor();
  failingTable = '';

  // EYRA unavailable: AI actions disabled, research search still works.
  aiAvailable = false;
  await home();
  await page.getByText('EYRA is currently unavailable. Research search remains accessible.').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Ask in EYRA' }).isDisabled(), true);
  await composer.fill('still searchable');
  assert.equal(await page.getByRole('button', { name: 'Search evidence' }).isEnabled(), true);
  aiAvailable = true;

  // The language choice translates the page in place, keeps the person's own
  // words, and returns to English without a reload.
  await home();
  const language = page.getByRole('combobox', { name: 'Language', exact: true }).first();
  await language.selectOption('es');
  await page.getByRole('link', { name: 'Proyectos', exact: true }).first().waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'es');
  assert.ok((await page.locator('.home-continue').innerText()).includes('Synthetic memory review'), 'own titles are not translated');
  await page.locator('select[translate="no"]').first().selectOption('ar');
  await page.getByRole('link', { name: 'المشاريع', exact: true }).first().waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.dir), 'rtl');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'right-to-left home fits');
  await page.locator('select[translate="no"]').first().selectOption('en');
  await page.getByRole('heading', { name: 'Continue your research' }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.dir), 'ltr');

  // Dark mode keeps readable contrast on the main text roles.
  await page.evaluate(() => localStorage.setItem('eylo-theme', 'dark'));
  await home();
  await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.classList.remove('light'); });
  await page.waitForTimeout(600); // let colour transitions finish before measuring
  const contrast = selector => page.locator(selector).first().evaluate(element => {
    const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number);
    const light = color => color.map(channel => channel / 255).map(channel => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
      .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
    const background = getComputedStyle(element.closest('.eylo-app-canvas')).backgroundColor;
    const [a, b] = [light(rgb(getComputedStyle(element).color)), light(rgb(background))].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });
  for (const selector of ['#home-title', '.calm-greeting', '.calm-note']) { const ratio = await contrast(selector); if (ratio < 4.5) console.log(selector, ratio, await page.locator(selector).first().evaluate(e => [getComputedStyle(e).color, getComputedStyle(e.closest('.eylo-app-canvas')).backgroundColor, document.documentElement.className])); assert.ok(ratio >= 4.5, `${selector} contrast`); }
  await capture('home-dark-1440');
  await page.evaluate(() => { document.documentElement.classList.remove('dark'); document.documentElement.classList.add('light'); });

  // Phones and tablets: no sideways scroll, tap targets at least 44px.
  for (const [width, height] of [[320, 700], [390, 844], [768, 1024], [1024, 800]]) {
    await page.setViewportSize({ width, height });
    await home();
    assert.ok(await overflow() <= 0, `home overflows at ${width}`);
    const small = await page.locator('.calm-home :is(a, button, .home-modes label)').evaluateAll(elements => elements
      .filter(element => element.offsetParent && !element.closest('.home-next') && element.getBoundingClientRect().height < 44)
      .map(element => element.textContent));
    assert.deepEqual(small, [], `small targets at ${width}`);
    await capture(`home-${width}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await home();
  await page.getByRole('navigation', { name: 'Primary mobile navigation' }).getByRole('link', { name: 'Library' }).click();
  await page.waitForURL(`${host}/library`);
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.getByRole('navigation', { name: 'Expanded mobile workspace navigation' }).waitFor();

  // Wayfinding: the phone menu says "Menu", lists every place once, and each link arrives.
  const places = [['Home', '/home'], ['Search', '/search'], ['Projects', '/projects'], ['Library', '/library'], ['Learn', '/learn'], ['Notes', '/notes'],
    ['Files', '/files'], ['Tasks', '/life'], ['Calendar', '/calendar'], ['History', '/history'], ['All tools', '/tools'], ['Settings', '/settings'], ['Profile', '/profile']];
  await home();
  assert.equal((await page.getByRole('button', { name: 'Open navigation menu' }).innerText()).trim(), 'Menu');
  await home();
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await capture('menu-390');
  for (const [name, path] of places) {
    await home();
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    const link = page.getByRole('navigation', { name: 'Expanded mobile workspace navigation' }).getByRole('link', { name, exact: true });
    assert.ok((await link.boundingBox()).height >= 56, `${name} is a large target`);
    await link.click();
    await page.waitForURL(url => url.pathname === path);
  }

  // Every inner page offers a labelled way Home; search keeps a way back to the workspace.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${host}/notes`);
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Home', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/home');
  await page.goto(`${host}/search`);
  const back = page.getByRole('navigation', { name: 'Return to your workspace' });
  await back.getByRole('link', { name: 'Home', exact: true }).waitFor();
  await capture('search-1440');
  await back.getByRole('link', { name: 'Projects', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/projects');
  for (const [name, path] of places) {
    await page.goto(`${host}/settings`);
    const bar = page.getByRole('navigation', { name: 'Workspace navigation' });
    if (!['Home', 'Search', 'Projects', 'Library', 'Learn'].includes(name)) await bar.getByRole('button', { name: 'More' }).click();
    await bar.getByRole('link', { name, exact: true }).click();
    await page.waitForURL(url => url.pathname === path);
  }

  assert.deepEqual(errors, [], 'no page errors');
  console.log('PASS fixture: home first session, modes, keyboard, Continue order and routes, partial failure, EYRA unavailable, dark contrast and responsive layout.');
} finally {
  await browser?.close();
  server.kill();
  await rm(out, { recursive: true, force: true });
}

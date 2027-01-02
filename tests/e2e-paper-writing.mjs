// Write a paper: cite saved papers, switch style, export to Word, follow citations.
// Real browser and Supabase client against isolated HTTP fixtures only.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { chromium } from 'playwright';
import { viteCli } from './fixtures/vite-cli.mjs';

const probe = createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const host = `http://127.0.0.1:${port}`, sb = 'https://eylo-paper-fixture.supabase.co';
const user = { id: '00000000-0000-4000-8000-000000000001', email: 'paper@example.org', aud: 'authenticated', role: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: {} };
const shots = process.argv[2];
const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
const json = (route, value, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(value) });
const row = (id, data) => ({ id, user_id: user.id, data, created_date: '2026-12-16T00:00:00Z', updated_date: '2026-12-16T00:00:00Z' });
const openAlexWork = (id, title) => ({ id: `https://openalex.org/${id}`, doi: `https://doi.org/10.5555/${id.toLowerCase()}`, title, type: 'article', publication_year: 2022, cited_by_count: 12, authorships: [{ author: { id: 'https://openalex.org/A1', display_name: 'Jane Smith' } }], primary_location: { source: { display_name: 'Fixture Journal' } } });

const server = spawn(process.execPath, [viteCli, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { env: { ...process.env, VITE_SUPABASE_URL: sb, VITE_SUPABASE_ANON_KEY: 'paper-public-fixture' }, stdio: 'ignore' });
let browser;
try {
  for (let attempt = 0; ; attempt++) {
    try { if ((await fetch(host)).ok) break; } catch { /* starting */ }
    if (attempt === 99 || server.exitCode !== null) throw new Error('Fixture server did not start');
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
  for (const width of [1440, 390]) {
    const papers = [
      row('1a2b3c4d-0000-4000-8000-000000000001', { title: 'Deep learning', doi: '10.1038/nature14539', authors: 'Yann LeCun, Yoshua Bengio, Geoffrey Hinton', source: 'OpenAlex', year: 2015, summary: 'Representation learning.' }),
      row('2a2b3c4d-0000-4000-8000-000000000002', { title: 'Withdrawn study', authors: 'Smith JA', source: 'PLOS ONE', year: 2020, is_retracted: true }),
    ];
    const context = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [], patches = [], created = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/api/capabilities', route => json(route, { ai: true, billing: false }));
    let invent = false;
    await context.route('**/api/eyra', route => json(route, { text: invent ? 'Claim [@fake2024-deadbeef].' : 'Layers learn representations [@lecun2015-1a2b3c4d].' }));
    await context.route('**/api/discovery?**', route => {
      const query = new URL(route.request().url()).searchParams;
      if (query.get('provider') === 'crossref') return json(route, { message: { DOI: '10.1038/nature14539', title: ['Deep learning'], author: [['Yann', 'LeCun'], ['Yoshua', 'Bengio'], ['Geoffrey', 'Hinton']].map(([given, family]) => ({ given, family })), 'container-title': ['Nature'], published: { 'date-parts': [[2015]] }, volume: '521', issue: '7553', page: '436-444', type: 'journal-article' } });
      if (query.get('link') === 'self') return json(route, { meta: { count: 1 }, results: [openAlexWork('W9', 'Deep learning')] });
      const start = { references: 1992, cited_by: 2016, related: 2009 }[query.get('link')];
      const others = Array.from({ length: 19 }, (_, index) => ({ ...openAlexWork(`W${start}${index}`, `Connected study ${start}-${index}`), publication_year: start + index * 7 % (start === 2016 ? 11 : 22), cited_by_count: Math.round(10 ** (index * 5 % 17 / 4)) }));
      return json(route, { meta: { count: start === 2016 ? 48211 : 20 }, results: [openAlexWork(query.get('link') === 'cited_by' ? 'W21' : 'W20', query.get('link') === 'cited_by' ? 'A later paper' : 'An earlier paper'), ...others] });
    });
    await context.route(`${sb}/**`, async route => {
      const request = route.request(), url = new URL(request.url());
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (url.pathname.endsWith('/token')) return json(route, { user, access_token: 'paper-fixture-access', refresh_token: 'paper-fixture-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600 });
      if (url.pathname.endsWith('/user')) return json(route, user);
      if (!url.pathname.endsWith('/saved_papers')) return json(route, []);
      if (request.method() === 'POST') { const body = request.postDataJSON(), item = { ...row('3a2b3c4d-0000-4000-8000-000000000003', {}), ...(Array.isArray(body) ? body[0] : body) }; created.push(item); return json(route, item, 201); }
      const id = url.searchParams.get('id')?.slice(3), data = url.searchParams.get('data');
      const wanted = data?.startsWith('cs.') ? JSON.parse(data.slice(3)) : {};
      const rows = papers.filter(item => (!id || item.id === id) && Object.entries(wanted).every(([key, value]) => item.data[key] === value));
      if (request.method() === 'PATCH') { patches.push(request.postDataJSON()); rows.forEach(item => Object.assign(item, request.postDataJSON())); }
      return json(route, request.headers().accept?.includes('vnd.pgrst.object') ? rows[0] : rows);
    });
    await page.goto(host + '/login');
    const orb = page.locator('.product-identity-eyra img').first();
    if (await orb.count()) {
      const box = await orb.evaluate(image => ({ natural: image.naturalWidth, width: image.getBoundingClientRect().width, fit: getComputedStyle(image).objectFit }));
      assert.ok(box.natural === 128 && box.width >= 40 && box.fit === 'contain', 'The whole EYRA mark is visible beside the sign-in form');
      if (shots) { await mkdir(shots, { recursive: true }); await page.locator('.product-identity-eyra').first().screenshot({ path: `${shots}/orb-${width}.png` }); }
    }
    await page.getByLabel('Email address').fill(user.email);
    await page.getByLabel('Password').fill('Synthetic-fixture-password');
    await page.getByRole('button', { name: 'Continue with password' }).click();
    await page.waitForURL(url => !url.pathname.includes('/login'));

    await page.goto(host + '/documents/new?template=paper');
    const editor = page.getByLabel('Document text (Markdown)');
    await editor.waitFor();
    assert.match(await editor.inputValue(), /## Methods/);
    const tools = page.getByRole('region', { name: 'Citations and references' });
    await editor.evaluate(element => { const at = element.value.indexOf('What is known'); element.focus(); element.setSelectionRange(at, at); });
    await tools.getByRole('button', { name: 'Cite Deep learning' }).click();
    assert.match(await editor.inputValue(), /\[@lecun2015-1a2b3c4d\] What is known/);
    await tools.getByText('521', { exact: false }).first().waitFor();
    assert.match(await tools.getByRole('list').last().innerText(), /LeCun, Y\., Bengio, Y\., & Hinton, G\. \(2015\)\. Deep learning\. Nature, 521\(7553\), 436–444\./);
    await page.waitForTimeout(300);
    assert.equal(patches.length, 1, 'Crossref details are stored once on the private record');
    await tools.getByRole('button', { name: 'Cite Withdrawn study' }).click();
    await tools.getByText('"Withdrawn study" is marked as retracted.').waitFor();
    await tools.getByLabel('Citation style').selectOption('ieee');
    await tools.getByText('[1] Y. LeCun', { exact: false }).waitFor();
    if (shots) await page.screenshot({ path: `${shots}/paper-${width}.png`, fullPage: true });

    const [word] = await Promise.all([page.waitForEvent('download'), tools.getByRole('button', { name: 'Export to Word' }).click()]);
    assert.equal(word.suggestedFilename(), 'Untitled paper.docx');
    assert.equal((await readFile(await word.path())).subarray(0, 2).toString(), 'PK');
    const [bib] = await Promise.all([page.waitForEvent('download'), tools.getByRole('button', { name: 'BibTeX' }).click()]);
    assert.match(await readFile(await bib.path(), 'utf8'), /@article\{lecun2015-1a2b3c4d,/);

    await tools.getByText('Draft a section with EYRA').click();
    await tools.getByRole('checkbox').first().check();
    invent = true;
    await tools.getByRole('button', { name: 'Draft section' }).click();
    await tools.getByText('EYRA cited a source that is not in your selection', { exact: false }).waitFor();
    invent = false;
    await tools.getByRole('button', { name: 'Draft section' }).click();
    await tools.getByText('Layers learn representations [1].', { exact: false }).waitFor();
    await tools.getByRole('button', { name: 'Insert into my paper' }).click();
    assert.match(await editor.inputValue(), /Layers learn representations \[@lecun2015-1a2b3c4d\]\./);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No horizontal overflow in the editor');

    await page.goto(host + '/library');
    await page.getByRole('button', { name: 'Connected papers' }).first().click();
    const connected = page.getByRole('region', { name: 'Papers connected to Deep learning' });
    await connected.getByText('An earlier paper').waitFor();
    await connected.getByRole('button', { name: 'Cited by' }).click();
    await connected.getByText('A later paper').waitFor();
    if (shots) await connected.screenshot({ path: `${shots}/connected-${width}.png` });
    await connected.getByRole('button', { name: 'Save A later paper' }).click();
    await connected.getByText('Saved', { exact: true }).waitFor();
    assert.equal(created.length, 1);
    assert.match(JSON.stringify(created[0]), /Fixture Journal/);
    await connected.getByRole('button', { name: 'Map', exact: true }).click();
    const map = connected.getByRole('group', { name: 'Citation map of Deep learning' });
    await map.waitFor();
    const later = map.getByRole('button', { name: 'A later paper, 2022, Cited by' });
    assert.equal(await map.getByRole('button').count(), 59, 'Sixty results, one of them in two lists, are each drawn once');
    await later.focus();
    await page.keyboard.press('Enter');
    assert.equal(await later.getAttribute('aria-pressed'), 'true');
    await connected.getByRole('link', { name: /A later paper/ }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No horizontal overflow with the map open');
    if (shots) await connected.screenshot({ path: `${shots}/map-${width}.png` });
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`paper writing ${width}px: pass`);
  }
} finally {
  await browser?.close();
  server.kill();
}

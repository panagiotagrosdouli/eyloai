import { viteCli } from './fixtures/vite-cli.mjs';
// Browser + actual Supabase client against isolated HTTP fixtures only.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdir, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

const probe = createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const host = `http://127.0.0.1:${port}`, sb = 'https://eylo-library-fixture.supabase.co';
const user = { id: '00000000-0000-4000-8000-000000000001', email: 'library@example.org', aud: 'authenticated', role: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: {} };
const projectA = '10000000-0000-4000-8000-000000000001', projectB = '10000000-0000-4000-8000-000000000002';
const emptyProject = '10000000-0000-4000-8000-000000000003';
const paperB = '20000000-0000-4000-8000-000000000001', paperB2 = '20000000-0000-4000-8000-000000000002';
const row = (id, data) => ({ id, user_id: user.id, data, created_date: '2026-11-16T00:00:00Z', updated_date: '2026-11-16T00:00:00Z' });
const recentCount = process.env.EYLO_LIBRARY_REPRO === '1' ? 2 : 1001;
const tables = {
  projects: [row(projectA, { title: 'Current project' }), ...Array.from({ length: recentCount - 1 }, (_, index) => row(randomUUID(), { title: `Other project ${index}` })), row(projectB, { title: 'Older selected project', goal: 'Preserve project evidence' }), row(emptyProject, { title: 'Empty project' })],
  saved_papers: [
    ...Array.from({ length: recentCount }, (_, index) => row(randomUUID(), { title: `Recent unrelated paper ${index}`, project_id: projectA })),
    row(paperB, { title: 'Older focused publication', doi: '10.1234/retained', authors: 'Fixture Author', project_id: projectB, url: 'javascript:window.__unsafeLibraryLink=true' }),
    row(paperB2, { title: 'Second selected publication', doi: '10.1234/second', project_id: projectB, url: 'https://publisher.example/second' }),
  ],
  saved_researchers: [row(randomUUID(), { name: 'Selected project researcher', project_id: projectB, profile_url: 'https://user:secret@publisher.example/profile' }), row(randomUUID(), { name: 'Unrelated researcher', project_id: projectA })],
  saved_opportunities: [row(randomUUID(), { title: 'Selected project funding', project_id: projectB, url: 'data:text/html,unsafe' }), row(randomUUID(), { title: 'Unrelated funding', project_id: projectA, description: 'FundingReference'.repeat(16) })],
};
const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
const json = (route, value, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(value) });
const server = spawn(process.execPath, [viteCli, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  env: { ...process.env, VITE_SUPABASE_URL: sb, VITE_SUPABASE_ANON_KEY: 'library-public-fixture' }, stdio: 'ignore',
});
let browser;
try {
  for (let attempt = 0; ; attempt++) {
    try { if ((await fetch(host)).ok) break; } catch { /* starting */ }
    if (attempt === 99 || server.exitCode !== null) throw new Error('Library fixture server did not start');
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [], reads = [];
    let failFocused = false, injectForeign = false;
    let claimWrites = 0;
    delete tables.projects.find(item => item.id === projectB).data.claim_inspector;
    let releaseDelayed, delayedStarted;
    let holdProjectB = false;
    page.on('pageerror', error => errors.push(error.message));
    let companionCapability = false, companionRequests = 0;
    await context.route('**/api/capabilities', route => companionCapability === null
      ? json(route, { error: 'Synthetic status outage' }, 503)
      : json(route, { ai: companionCapability, billing: false }));
    await context.route('**/api/eyra', route => {
      companionRequests++;
      assert.equal(route.request().headers().authorization, 'Bearer library-fixture-access');
      const body = route.request().postDataJSON();
      assert.match(body.prompt, /Older focused publication/);
      assert.equal(Boolean(body.enable_project_tools), false, 'Companion is read-only');
      return json(route, { text: '## Related Directions\nSynthetic companion guide for fixture testing.' });
    });
    await context.route('**/api/discovery?**', route => {
      const query = new URL(route.request().url()).searchParams;
      assert.equal(query.get('provider'), 'crossref');
      assert.equal(query.get('doi'), '10.1234/retained');
      return json(route, { message: {
        DOI: '10.1234/retained',
        title: ['Older focused publication'],
        'updated-by': [{ DOI: '10.1234/fixture-notice', type: 'retraction', label: 'Retraction', source: 'publisher' }],
      } });
    });
    await context.route(`${sb}/**`, async route => {
      const request = route.request(), url = new URL(request.url());
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (url.pathname.endsWith('/token')) return json(route, { user, access_token: 'library-fixture-access', refresh_token: 'library-fixture-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600 });
      if (url.pathname.endsWith('/user')) return json(route, user);
      if (url.pathname.endsWith('/logout')) return json(route, {});
      const table = url.pathname.split('/').at(-1);
      if (!(table in tables)) return json(route, []);
      const filters = [...url.searchParams].filter(([, value]) => value.startsWith('eq.'));
      assert.equal(url.searchParams.get('user_id'), `eq.${user.id}`, 'Private reads must carry the owner predicate');
      const target = url.searchParams.get('data');
      const expectedData = target?.startsWith('cs.') ? JSON.parse(target.slice(3)) : null;
      if (table === 'saved_papers' && failFocused && url.searchParams.get('id') === `eq.${paperB}`) return json(route, { message: 'Temporary failure' }, 503);
      let rows = tables[table].filter(row => filters.every(([key, value]) => String(row[key]) === value.slice(3))
        && (!expectedData || Object.entries(expectedData).every(([key, value]) => row.data[key] === value)));
      if (request.method() === 'PATCH') {
        if (table === 'projects' && request.postDataJSON()?.data?.claim_inspector) claimWrites++;
        rows.forEach(row => Object.assign(row, { ...request.postDataJSON(), updated_date: new Date().toISOString() }));
      }
      else assert.equal(request.method(), 'GET', 'Fixture permits only the explicit project-link write');
      if (table === 'saved_papers' && expectedData?.project_id === projectB && holdProjectB) {
        delayedStarted();
        await new Promise(resolve => { releaseDelayed = resolve; });
      }
      if (table === 'saved_papers' && expectedData?.project_id === projectB && injectForeign) rows = [row(paperB, { title: 'Foreign owner canary', project_id: projectB })].map(row => ({ ...row, user_id: '00000000-0000-4000-8000-000000000002' }));
      const single = request.headers().accept?.includes('application/vnd.pgrst.object+json');
      if (single && !rows.length) return json(route, { code: 'PGRST116', message: 'No visible row' }, 406);
      // PostgREST ranges are inclusive, matching Supabase .range(start, end).
      const offset = Number(url.searchParams.get('offset')) || 0;
      const limit = Number(url.searchParams.get('limit')) || rows.length;
      const range = request.headers().range || `${offset}-${Math.max(offset, offset + limit - 1)}`;
      const [, startText, endText] = range.match(/^(\d+)-(\d+)$/) || [];
      const start = Number(startText || 0), end = Number(endText || Math.max(0, rows.length - 1));
      reads.push({ table, id: url.searchParams.get('id'), projectId: expectedData?.project_id, range });
      return json(route, single ? rows[0] : rows.slice(start, end + 1));
    });
    await page.goto(host + '/login');
    await page.getByLabel('Email address').fill(user.email);
    await page.getByLabel('Password').fill('Synthetic-fixture-password');
    await page.getByRole('button', { name: 'Continue with password' }).click();
    await page.waitForURL(url => !url.pathname.includes('/login'));

    await page.goto(`${host}/projects/${projectB}?tab=evidence`);
    const inspector = page.getByRole('region', { name: 'Scientific Claim Inspector', exact: true });
    const draft = inspector.getByLabel('Draft claim');
    const inspect = inspector.getByRole('button', { name: 'Inspect claim' });
    const saveClaim = inspector.getByRole('button', { name: 'Save in project' });
    const firstPaper = inspector.getByRole('checkbox', { name: 'Older focused publication' });
    const secondPaper = inspector.getByRole('checkbox', { name: 'Second selected publication' });
    await draft.fill('An older focused publication offers useful context');
    await firstPaper.check();
    await inspect.click();
    assert.equal(await saveClaim.isEnabled(), true);
    await firstPaper.uncheck();
    await secondPaper.check();
    assert.equal(await saveClaim.isDisabled(), true, 'Changing the selected sources invalidates the inspected report');
    assert.equal(claimWrites, 0);
    await inspector.getByRole('status').filter({ hasText: 'Inspect again' }).waitFor();
    await inspect.click();
    await draft.fill('A second selected publication offers useful context');
    assert.equal(await saveClaim.isDisabled(), true, 'Editing the claim invalidates the inspected report');
    assert.equal(claimWrites, 0);
    await inspect.click();
    assert.equal(await saveClaim.isEnabled(), true);
    await saveClaim.click();
    await page.waitForFunction(() => !document.querySelector('[aria-labelledby="claim-inspector-title"] button.bg-primary')?.disabled);
    const persisted = tables.projects.find(item => item.id === projectB).data.claim_inspector;
    assert.equal(claimWrites, 1);
    assert.deepEqual(persisted.evidence_ids, [paperB2]);
    assert.deepEqual(persisted.evidence.map(item => item.id), [paperB2]);
    assert.equal(persisted.claim, 'A second selected publication offers useful context');
    await page.reload();
    await draft.waitFor();
    assert.equal(await draft.inputValue(), persisted.claim);
    await secondPaper.waitFor();
    assert.equal(await secondPaper.isChecked(), true);
    assert.equal(await saveClaim.isEnabled(), true);
    console.log(`PASS claim inspector evidence and receipt at ${width}px`);

    await page.goto(`${host}/library?focus=${paperB}`);
    const sidebar = page.locator('#desktop-workspace-sidebar');
    if (width >= 1024) {
      await sidebar.waitFor({ state: 'visible' });
      const measureRail = () => sidebar.evaluate(element => ({
        position: getComputedStyle(element).position,
        width: Math.round(element.getBoundingClientRect().width),
        mainLeft: Math.round(document.querySelector('#main-content').getBoundingClientRect().left),
      }));
      const expanded = await measureRail();
      assert.equal(expanded.position, 'fixed');
      assert.equal(expanded.width, 248);
      assert.equal(expanded.mainLeft, expanded.width);
      await page.getByRole('button', { name: 'Collapse workspace sidebar', exact: true }).click();
      const collapsed = await measureRail();
      assert.equal(collapsed.position, 'fixed');
      assert.equal(collapsed.width, 76);
      assert.equal(collapsed.mainLeft, collapsed.width);
      await page.getByRole('button', { name: 'Expand workspace sidebar', exact: true }).click();
      assert.equal((await measureRail()).width, expanded.width);
    } else {
      await sidebar.waitFor({ state: 'hidden' });
      assert.equal(await page.locator('#main-content').evaluate(element => Math.round(element.getBoundingClientRect().left)), 0);
    }
    await page.waitForFunction(() => document.querySelector('h4') || document.querySelector('main [role="alert"]'));
    assert.deepEqual(await page.locator('main h4').allTextContents(), ['Older focused publication'], 'An exact old-paper link must render that paper only, rather than unrelated recent records');
    // Capability status is not a successful AI invocation. Inactive and
    // unknown deployments must not send private paper metadata to /api/eyra.
    await page.getByRole('button', { name: 'EYRA Research Companion', exact: true }).click();
    await page.getByText('EYRA is not enabled on this deployment. You can still read, organize and link your sources.', { exact: true }).waitFor();
    assert.equal(companionRequests, 0);
    companionCapability = null;
    await page.getByRole('button', { name: 'Check EYRA again', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'EYRA availability could not be verified' }).waitFor();
    assert.equal(companionRequests, 0);
    companionCapability = true;
    await page.getByRole('button', { name: 'Check EYRA again', exact: true }).click();
    await page.getByText('Synthetic companion guide for fixture testing.', { exact: true }).waitFor();
    await page.getByText('AI suggestions based on paper metadata, not verified findings. Check the original source.', { exact: true }).waitFor();
    assert.equal(companionRequests, 1);
    const companion = page.getByRole('button', { name: 'EYRA Research Companion', exact: true });
    assert.equal(await companion.getAttribute('aria-expanded'), 'true');
    await companion.click();
    assert.equal(await companion.getAttribute('aria-expanded'), 'false');
    await companion.click();
    assert.equal(await companion.getAttribute('aria-expanded'), 'true');
    assert.equal(companionRequests, 1, 'Reopening a guide does not invoke EYRA again');
    await companion.click();
    companionCapability = false;

    assert.equal(await page.getByRole('link', { name: 'Open source for Older focused publication', exact: true }).count(), 0, 'Executable source URLs must not become links');
    await page.getByRole('button', { name: 'Verify citation metadata', exact: true }).click();
    await page.getByRole('status').getByText('Crossref update notices: Retraction notice found for this work', { exact: true }).waitFor();
    assert.equal(await page.getByRole('link', { name: 'Open notice record', exact: true }).getAttribute('href'),
      'https://api.crossref.org/works/10.1234%2Ffixture-notice');

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export RIS', exact: true }).click();
    const content = await readFile(await (await download).path(), 'utf8');
    assert.match(content, /TI  - Older focused publication/);
    assert.equal([...content.matchAll(/^TY  - /gm)].length, 1);
    assert.doesNotMatch(content, /Recent unrelated|javascript:/);
    const beforeOwnerMismatch = reads.length;
    assert.equal(await page.evaluate(async () => {
      const { supabaseEntities } = await import('/src/services/supabase-entities.js');
      try { await supabaseEntities.SavedPaper.filter({}, '-created_date', 1000, 'different-owner'); }
      catch (error) { return error.code; }
    }), 'ENTITY_OWNER_CHANGED');
    assert.equal(reads.length, beforeOwnerMismatch, 'Expected-owner mismatch is rejected before a private table query');

    // A reloaded project-scoped Library must return to the exact project,
    // not the generic project list. Query values are not breadcrumb labels.
    await page.goto(`${host}/library?project_id=${projectB}&focus=${paperB}`);
    await page.getByRole('heading', { name: 'Older focused publication', exact: true }).waitFor();
    const directBack = page.getByRole('link', { name: 'Back to Project', exact: true });
    assert.equal(await directBack.getAttribute('href'), '/projects/' + projectB);
    const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb', exact: true });
    assert.equal(await breadcrumb.getByRole('link', { name: 'Project', exact: true }).getAttribute('href'), '/projects/' + projectB);
    assert.equal(await breadcrumb.getByText('Library', { exact: true }).getAttribute('aria-current'), 'page');
    assert.ok(!(await breadcrumb.innerText()).includes(projectB));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);

    await page.goto(`${host}/research-journey?project_id=${projectB}`);
    await page.getByRole('heading', { name: 'Recently linked research records', exact: true }).waitFor();
    assert.equal(await page.getByRole('link', { name: 'Open Library', exact: true }).getAttribute('href'), `/library?project_id=${projectB}`);
    await page.getByRole('link', { name: 'Open Library', exact: true }).click();
    await page.getByRole('heading', { name: 'Older focused publication', exact: true }).waitFor();
    assert.equal(await page.getByRole('link', { name: 'Back to previous EYLO page', exact: true }).getAttribute('href'), '/research-journey?project_id=' + projectB);
    assert.deepEqual(await page.locator('main h4').allTextContents(), ['Older focused publication', 'Second selected publication']);
    assert.equal(await page.getByRole('combobox', { name: 'Filter Library by project', exact: true }).inputValue(), projectB);
    assert.ok(await page.getByRole('option', { name: 'Older selected project', exact: true }).count() > 0, 'A project older than the recent1000 list is retained');
    assert.equal(await page.getByRole('link', { name: 'Open review protocol', exact: true }).getAttribute('href'), `/literature-review?project_id=${projectB}`);
    const projectDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export RIS', exact: true }).click();
    const projectRis = await readFile(await (await projectDownload).path(), 'utf8');
    assert.equal([...projectRis.matchAll(/^TY  - /gm)].length, 2);
    assert.doesNotMatch(projectRis, /Recent unrelated/);
    await page.getByRole('button', { name: /^Researchers/ }).click();
    await page.getByRole('heading', { name: 'Selected project researcher', exact: true }).waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Unrelated researcher', exact: true }).count(), 0);
    assert.equal(await page.getByRole('link', { name: /Open researcher profile/ }).count(), 0);
    await page.getByRole('button', { name: /^Opportunities/ }).click();
    await page.getByRole('heading', { name: 'Selected project funding', exact: true }).waitFor();
    assert.equal(await page.getByRole('link', { name: /Open official source/ }).count(), 0);
    const opportunityLayout = await page.evaluate(() => ({
      viewport: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      // Only geometry and tag/class identifiers from synthetic fixture DOM.
      overflowing: Array.from(document.querySelectorAll('body *')).flatMap(element => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return rect.width && style.visibility !== 'hidden' && rect.right > innerWidth + 1
          ? [{ tag: element.tagName, className: element.getAttribute('class')?.slice(0, 180) || '', right: Math.round(rect.right), width: Math.round(rect.width) }]
          : [];
      }).slice(0, 16),
    }));
    assert.ok(opportunityLayout.documentWidth <= opportunityLayout.viewport + 1, JSON.stringify(opportunityLayout));

    await page.getByRole('combobox', { name: 'Filter Library by project', exact: true }).selectOption(projectA);
    await page.getByRole('heading', { name: 'Unrelated funding', exact: true }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('project_id'), projectA);
    assert.equal(await page.getByRole('heading', { name: 'Selected project funding', exact: true }).count(), 0);
    const removeFunding = page.getByRole('button', { name: 'Remove Unrelated funding from library', exact: true });
    assert.ok(await removeFunding.evaluate(element => {
      const rect = element.getBoundingClientRect();
      return rect.width >= 44 && rect.left >= 0 && rect.right <= innerWidth + 1;
    }), 'Long unbroken funding metadata must not displace the remove action');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    await page.goto(`${host}/library?project_id=${emptyProject}`);
    await page.getByText('No papers linked to this project', { exact: true }).waitFor();
    await page.getByRole('button', { name: /^Researchers/ }).click();
    await page.getByText('No researchers linked to this project', { exact: true }).waitFor();
    await page.getByRole('button', { name: /^Opportunities/ }).click();
    await page.getByText('No opportunities linked to this project', { exact: true }).waitFor();

    await page.goto(`${host}/library?project_id=${projectA}&focus=${paperB}`);
    await page.getByRole('alert').filter({ hasText: 'This collection could not be loaded.' }).waitFor();
    assert.equal(await page.locator('main h4').count(), 0, 'Focus cannot override the selected project');
    assert.equal(await page.getByRole('button', { name: 'Export RIS', exact: true }).count(), 0);
    const beforeForeign = reads.length;
    await page.goto(`${host}/library?project_id=10000000-0000-4000-8000-000000000999`);
    await page.getByText(/The requested private Library view could not be loaded/).waitFor();
    assert.equal(reads.slice(beforeForeign).filter(read => read.table !== 'projects').length, 0, 'No collections read after denied project access');

    failFocused = true;
    await page.goto(`${host}/library?focus=${paperB}`);
    await page.getByRole('alert').filter({ hasText: 'This collection could not be loaded.' }).waitFor();
    assert.equal(await page.locator('main h4').count(), 0);
    failFocused = false;
    await page.getByRole('button', { name: 'Retry loading', exact: true }).click();
    await page.getByRole('heading', { name: 'Older focused publication', exact: true }).waitFor();

    injectForeign = true;
    await page.goto(`${host}/library?project_id=${projectB}`);
    await page.getByRole('alert').filter({ hasText: 'This collection could not be loaded.' }).waitFor();
    assert.equal(await page.getByText('Foreign owner canary', { exact: true }).count(), 0);
    injectForeign = false;

    holdProjectB = true;
    const started = new Promise(resolve => { delayedStarted = resolve; });
    await page.getByRole('button', { name: 'Retry loading', exact: true }).click();
    await started;
    await page.getByRole('link', { name: 'Show entire Library', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Showing 50 of 100 loaded papers so far.' }).waitFor();
    assert.equal(await page.locator('main h4').count(), 50);
    releaseDelayed();
    holdProjectB = false;
    await page.waitForTimeout(100);
    assert.equal(await page.getByRole('heading', { name: 'Older focused publication', exact: true }).count(), 0, 'An obsolete scoped load cannot overwrite a newer whole-Library view');
    await page.getByRole('button', { name: 'Show more records', exact: true }).click();
    assert.equal(await page.locator('main h4').count(), 100);
    await page.getByRole('searchbox', { name: 'Search saved library items', exact: true }).fill('Recent unrelated paper 100');
    assert.equal(await page.getByRole('button', { name: 'Show more records', exact: true }).count(), 0);
    await page.goto(`${host}/library`);
    await page.reload();
    await page.getByRole('status').filter({ hasText: 'Showing 50 of 100 loaded papers so far.' }).waitFor();
    const readsBeforeOlderPage = reads.length;
    await page.getByRole('button', { name: 'Load older papers', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Showing 150 of 200 loaded papers so far.' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Load older papers', exact: true }).count(), 1);
    assert.ok(reads.slice(readsBeforeOlderPage).some(read => read.table === 'saved_papers' && read.range === '100-200'), 'Loading older records must request the next database range');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    assert.deepEqual(errors, []);
    assert.ok(reads.some(read => read.table === 'saved_papers' && read.projectId === projectB));
    if (process.env.EYLO_E2E_ARTIFACT_DIR) {
      await page.goto(`${host}/library?project_id=${projectB}`);
      await page.getByRole('heading', { name: 'Older focused publication', exact: true }).waitFor();
      await mkdir(process.env.EYLO_E2E_ARTIFACT_DIR, { recursive: true });
      await page.screenshot({ path: `${process.env.EYLO_E2E_ARTIFACT_DIR}/library-project-${width}.png`, fullPage: true, animations: 'disabled' });
    }
    await context.close();
    console.log(`PASS ${width}px: exact old source, matching RIS, owner-checked project scope across all collections, safe source links, direct Journey handoff, recovery, stale-load rejection and bounded cards. Synthetic HTTP, not hosted RLS.`);
  }
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}

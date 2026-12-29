import assert from 'node:assert/strict';
import { DIRECTORY, toolHref } from '../../src/lib/product-directory.mjs';
import { PRODUCT_DESTINATIONS, PROJECT_DESTINATIONS } from '../../src/lib/product-destinations.mjs';

// Visible controls a screen reader would announce with no name.
function unnamedControls(page) {
  return page.evaluate(() => {
    const text = node => (node?.textContent || '').trim();
    const named = el => el.getAttribute('aria-label')?.trim()
      || (el.getAttribute('aria-labelledby') || '').split(/\s+/).some(id => id && text(document.getElementById(id)))
      || el.getAttribute('title')?.trim()
      || [...(el.labels || [])].some(text)
      || (/^(BUTTON|A|SUMMARY)$/.test(el.tagName) && (text(el) || el.querySelector('img[alt]:not([alt=""]), svg[aria-label], svg title')))
      || (el.tagName === 'INPUT' && /^(submit|button|reset)$/.test(el.type) && el.value)
      || el.getAttribute('placeholder')?.trim();
    const issues = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary')]
      .filter(el => el.getClientRects().length && !el.closest('[aria-hidden="true"], [inert]') && !named(el))
      .map(el => 'unnamed ' + el.tagName.toLowerCase() + (el.type ? '[' + el.type + ']' : '') + ' ' + String(el.className).slice(0, 60));
    for (const img of document.querySelectorAll('img:not([alt])')) issues.push('img without alt ' + img.getAttribute('src'));
    return issues;
  });
}

export async function verifyDirectoryRoutes(page, host, projectId) {
  const errors = [];
  const failures = [];
  const capture = error => {
    // Keep diagnostics scoped to the synthetic fixture; omit query strings and raw error payloads.
    const route = new URL(page.url()).pathname;
    const kind = ['Error', 'TypeError', 'ReferenceError', 'SyntaxError', 'RangeError'].includes(error.name) ? error.name : 'UnknownError';
    errors.push(`Browser page error (${kind}) at ${route}`);
  };
  page.on('pageerror', capture);
  const onConsole = message => {
    if (message.type() !== 'error') return;
    const value = message.text();
    const kind = value.match(/status of (\d{3})/)?.[1] || value.match(/net::ERR_[A-Z_]+/)?.[0]
      || ['CORS', 'Content Security Policy', 'Failed to load', 'React', 'WebSocket', 'manifest', 'preload'].find(k => value.includes(k)) || 'other';
    let resource = 'unknown';
    try {
      const url = new URL(message.location().url);
      resource = url.pathname.match(/^\/(?:api|rest\/v1|auth\/v1)\/[a-zA-Z0-9_-]+/)?.[0] || url.protocol;
    } catch { /* No resource attached. */ }
    console.log('Directory diagnostic', kind, resource);
    failures.push('Browser console failure ' + kind + ' ' + resource);
  };
  page.on('console', onConsole);
  const routes = new Set(DIRECTORY.map(toolHref));
  const checked = new Set();
  const project = '/projects/' + projectId;
  const measure = async (path, width) => {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const extra = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth);
    if (extra > 1) failures.push(path + ' at ' + width + 'px overflows by ' + extra + 'px');
  };
  const checkWidth = async path => {
    for (const width of [320, 768, 1440, 390]) await measure(path, width);
  };
  try {
    for (const path of routes) {
      const response = await page.goto(host + path, { waitUntil: 'domcontentloaded' });
      assert.ok(response?.ok(), 'Directory document failed for ' + path);
      assert.equal(new URL(response.url()).origin, host, path);
      await page.getByRole('heading').first().waitFor();
      if (path === '/radar') await page.getByLabel('Focus on', { exact: true }).waitFor();
      if (path === '/home?eyra=open') await page.getByRole('dialog').first().waitFor();
      assert.equal(new URL(page.url()).pathname, path.split('?')[0], path);
      assert.equal(await page.getByText(/^(Unknown tool\.|Page not found)$/i).count(), 0, path);
      assert.equal(await page.getByText('This page could not load.', { exact: true }).count(), 0, path);
      if (path !== '/home?eyra=open') {
        const skip = page.getByRole('link', { name: 'Skip to content' });
        await skip.focus();
        await skip.press('Enter');
        assert.equal(await page.evaluate(() => document.activeElement?.id), 'main-content', path);
      }
      await checkWidth(path);
      for (const issue of await unnamedControls(page)) failures.push(path + ': ' + issue);
      const target = PROJECT_DESTINATIONS.find(item => item.href === path);
      if (target) {
        const link = page.getByRole('link', { name: 'Open ' + target.title, exact: true });
        await link.waitFor();
        assert.equal(await link.getAttribute('href'), project + target.suffix);
        await link.click();
        await page.waitForURL(host + project + target.suffix);
        if (target.suffix.startsWith('?')) {
          await page.locator('button[aria-pressed=true]').filter({ hasText: /Overview|Evidence|Reproducibility|Timeline|EYRA/ }).first().waitFor();
        } else {
          await page.getByRole('heading').first().waitFor();
        }
        await checkWidth(project + target.suffix);
      }
      checked.add(path);
      console.log('Directory route checked', path);
    }
    await page.goto(host + project + '?tab=evidence');
    await page.locator('#project-evidence-title').waitFor();
    await page.keyboard.press('Control+k');
    await page.locator('[cmdk-input]').fill('Research Journal');
    await page.getByRole('option', { name: 'Research Journal', exact: true }).click();
    await page.waitForURL(host + project + '/research/journal');
    await page.getByRole('heading', { name: 'Research Journal', exact: true }).waitFor();
    await page.goBack();
    await page.locator('#project-evidence-title').waitFor();
    assert.deepEqual([...errors, ...failures], []);
    assert.deepEqual(PRODUCT_DESTINATIONS.map(([id]) => id), Array.from({ length: 77 }, (_, i) => i + 1));
    for (const [id, name, slug] of PRODUCT_DESTINATIONS) {
      const item = DIRECTORY.find(tool => tool.slug === slug);
      assert.ok(item, name + ' missing directory entry');
      const href = toolHref(item);
      assert.ok(checked.has(href), name + ' missing browser coverage');
      console.log('Product host checked', id, name, href);
    }
    console.log('PASS directory routes', routes.size, 'project destinations', PROJECT_DESTINATIONS.length);
  } finally {
    page.off('console', onConsole);
    page.off('pageerror', capture);
  }
}

export async function verifyResearchRecords(page, host, projectId) {
  const button = (label, target = page) => target.getByRole('button', { name: label, exact: true });
  const base = host + '/projects/' + projectId + '/research/';
  for (const [kind, singular, fields] of [
    ['experiments', 'experiment', ['Hypothesis', 'Method and analysis plan']],
    ['publications', 'publication', ['Journal or venue']],
    ['journal', 'entry', ['Observation']],
  ]) {
    await page.goto(base + kind);
    await button('New ' + singular).click();
    const form = page.getByRole('form', { name: 'Edit ' + singular });
    await form.getByLabel('Title').fill('Fixture ' + singular);
    for (const label of fields) await form.getByLabel(label, { exact: true }).fill('Supplied ' + label);
    await button('Save record').click();
    await page.getByText('Record saved to this project.', { exact: true }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'Fixture ' + singular, exact: true }).waitFor();
    console.log('PASS saved and reloaded', kind);
  }
  await button('Edit entry').click();
  const title = page.getByLabel('Title', { exact: true });
  await title.fill('Local draft');
  const second = await page.context().newPage();
  try {
    await second.goto(base + 'journal');
    await button('Edit entry', second).click();
    await second.getByLabel('Title', { exact: true }).fill('Concurrent revision');
    await button('Save record', second).click();
    await second.getByText('Record saved to this project.', { exact: true }).waitFor();
  } finally {
    await second.close();
  }
  await button('Save record').click();
  await page.getByRole('alert').filter({ hasText: /another tab/ }).waitFor();
  await button('Reload latest project').click();
  await button('Prepare a separate copy').waitFor();
  assert.equal(await title.inputValue(), 'Local draft');
  assert.equal(await button('Save record').isDisabled(), true);
  await button('Prepare a separate copy').click();
  await button('Save record').click();
  await page.getByText('Record saved to this project.', { exact: true }).waitFor();
  await page.reload();
  for (const name of ['Local draft', 'Concurrent revision']) {
    await page.getByRole('heading', { name, exact: true }).waitFor();
  }
  await page.goto(host + "/research-journey?project_id=" + projectId);
  const inventory = page.getByRole("region", { name: "Project records and reporting" });
  await inventory.getByRole("link", { name: /Research Journal.*2 saved records/ }).waitFor();
  for (const name of [/Experiment Lab.*1 saved record/, /Publication Tracker.*1 saved record/]) {
    await inventory.getByRole("link", { name }).waitFor();
  }
  console.log('PASS stale draft retained as an explicit copy alongside concurrent revision');
}

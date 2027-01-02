// Presses every visible button of every workspace page once, each on a fresh page,
// then every button that the first press revealed (windows, forms, menus), and
// fails on errors, covered or unnamed buttons, and buttons that do nothing.
// Takes about twenty-five minutes. Pass routes ("/calendar,/home") to check only those.
import assert from 'node:assert/strict';
import { entityRow, withEylo } from './fixtures/eylo-browser.mjs';

const PROJECT = '00000000-0000-4000-8000-0000000000aa', PAPER = '00000000-0000-4000-8000-0000000000bb';
const today = new Date().toISOString().slice(0, 10);
const work = n => ({ id: `https://openalex.org/W${n}`, doi: `https://doi.org/10.1000/w.${n}`, title: `Robotics study ${n}`, publication_year: 2026, publication_date: today, type: 'article', cited_by_count: n, abstract_inverted_index: { Robotics: [0], helps: [1], people: [2] }, authorships: [{ author: { id: `https://openalex.org/A${n}`, display_name: 'Ada Smith' }, institutions: [{ id: 'https://openalex.org/I1', display_name: 'Athens University' }] }] });
const tables = () => ({
  projects: [entityRow(PROJECT, { title: 'Robotics', goal: 'robotics navigation', status: 'active' })],
  saved_papers: [entityRow(PAPER, { title: 'Saved robotics paper', abstract: 'Robotics helps people move.', authors: ['Ada Smith'], year: 2025, source_id: 'W5', project_id: PROJECT })],
  search_history: [entityRow(crypto.randomUUID(), { query: 'robotics' })],
  life_tasks: [entityRow(crypto.randomUUID(), { title: 'Read the paper', status: 'todo', due_date: today })],
});

await withEylo('everybutton', async ({ host, signIn }) => {
  const open = () => signIn({ tables: tables(), eyra: body => body.response_json_schema ? {} : 'Answer', discovery: params => /openalex/.test(params.get('provider')) ? { results: [work(1), work(2)], meta: { count: 2 } } : {} });
  let routes = process.argv[2]?.split(',');
  if (!routes) {
    const { page, context } = await open();
    const hrefs = where => page.locator(where).evaluateAll(items => items.map(item => item.getAttribute('href')));
    await page.goto(`${host}/home`);
    await page.locator('#home-title').waitFor();
    await page.getByRole('button', { name: /^More/ }).click();
    const menu = await hrefs('header a[href^="/"]');
    await page.goto(`${host}/tools`);
    await page.locator('main a[href^="/"]').nth(20).waitFor();
    // `?eyra=open` covers Home with the EYRA window on purpose.
    routes = [...new Set([...menu, ...await hrefs('main a[href^="/"]'), '/settings', '/canvas', `/projects/${PROJECT}`])].filter(route => !route.includes('eyra=open'));
    await context.close();
  }
  const problems = [], queue = [...routes];
  let pressed = 0;
  const worker = async () => {
    const { page, context, errors } = await open();
    page.setDefaultTimeout(15_000);
    await context.grantPermissions(['notifications']);
    let outside = 0; // requests, downloads, dialogs, file pickers and new tabs
    for (const event of ['request', 'download', 'filechooser']) page.on(event, () => { outside += 1; });
    page.on('dialog', dialog => { outside += 1; (dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss()).catch(() => {}); });
    context.on('page', tab => { outside += 1; tab.close().catch(() => {}); });
    const load = async route => { await page.goto(host + route); await page.locator('main h1, main h2').first().waitFor(); await page.waitForTimeout(500); };
    const describe = button => button.evaluate(item => ({
      name: (item.getAttribute('aria-label') || /** @type {HTMLElement} */ (item).innerText || item.title || '').trim().replace(/\s+/g, ' ').slice(0, 60),
      active: item.matches('[aria-pressed=true],[aria-selected=true],[aria-current],[data-state=active],[aria-checked=true]'),
    }));
    const press = async (button, where) => {
      const { name, active } = await describe(button);
      const report = why => problems.push(`${where} · ${name || 'button'}: ${why}`);
      pressed += 1;
      if (!name) report('has no name');
      errors.length = 0;
      const before = { outside, url: page.url() };
      await page.evaluate(() => {
        const seen = { changes: 0, scroll: scrollY };
        Object.assign(window, { __seen: seen });
        new MutationObserver(list => { seen.changes += list.length; }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
        if (navigator.clipboard) navigator.clipboard.writeText = async () => { seen.changes += 1; };
      });
      try { await button.click({ timeout: 4000 }); } catch { report('cannot be clicked'); return name; }
      await page.waitForTimeout(450);
      const after = await page.evaluate(() => {
        const seen = /** @type {any} */ (window).__seen;
        return { reacted: !seen || seen.changes > 0 || seen.scroll !== scrollY || Boolean(document.fullscreenElement) || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || ''), text: document.body.innerText };
      }).catch(() => ({ reacted: true, text: '' }));
      if (errors.length) report(errors[0]);
      const broken = after.text.match(/something went wrong|page not found|\bundefined\b|\[object Object\]|\bNaN\b/i);
      if (broken) report(`shows “${broken[0]}”`);
      if (!active && !after.reacted && outside === before.outside && page.url() === before.url) report('does nothing');
      return name;
    };
    // Windows open outside `main`, so the second round looks everywhere but the header.
    const everywhere = 'main button, [role=dialog] button, [role=menu] [role=menuitem], [role=listbox] [role=option]';
    // An open window covers the page on purpose.
    const reach = async () => await page.locator('[aria-modal=true]').count() ? '[aria-modal=true] button' : everywhere;
    const names = async () => {
      const found = [];
      for (const item of await page.locator(await reach()).all()) if (await item.isVisible().catch(() => false) && await item.isEnabled().catch(() => false)) found.push((await describe(item)).name);
      return found;
    };
    while (queue.length) {
      const route = queue.shift();
      try {
        await load(route);
        const first = new Set(await names()), count = Math.min(await page.locator('main button').count(), 45), done = new Set();
        for (let index = 0; index < count; index += 1) {
          if (index) await load(route);
          const button = page.locator('main button').nth(index);
          if (!await button.count() || !await button.isVisible() || !await button.isEnabled()) continue;
          const opener = await press(button, route);
          if (new URL(page.url()).pathname !== new URL(host + route).pathname) continue;
          const revealed = [...new Set(await names())].filter(name => !first.has(name) && !done.has(name)).slice(0, 12);
          for (const name of revealed) {
            done.add(name);
            await load(route);
            await page.locator('main button').nth(index).click({ timeout: 4000 }).catch(() => {});
            await page.waitForTimeout(450);
            const inside = await reach();
            const positions = await page.locator(inside).evaluateAll((items, wanted) => items.flatMap((item, at) => (item.getAttribute('aria-label') || /** @type {HTMLElement} */ (item).innerText || item.title || '').trim().replace(/\s+/g, ' ').slice(0, 60) === wanted ? [at] : []), name);
            const inner = page.locator(inside).nth(positions[0] ?? 0);
            if (positions.length && await inner.isVisible() && await inner.isEnabled()) await press(inner, `${route} › ${opener}`);
          }
        }
      } catch (error) { problems.push(`${route}: ${error.message.slice(0, 160)}`); }
      console.log(`  ${route}: ${pressed} pressed, ${problems.length} problems`);
    }
    await context.close();
  };
  await Promise.all(Array.from({ length: Math.min(6, routes.length) }, worker));
  assert.deepEqual([...new Set(problems)], []);
  console.log(`PASS ${pressed} buttons on ${routes.length} pages`);
});

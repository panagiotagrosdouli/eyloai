// Every control on Home, and every entry of the workspace menus, must lead somewhere.
import assert from 'node:assert/strict';
import { entityRow, withEylo } from './fixtures/eylo-browser.mjs';

const PROJECT = '00000000-0000-4000-8000-0000000000aa', PAPER = '00000000-0000-4000-8000-0000000000bb';
const today = new Date().toISOString().slice(0, 10);
const work = (n, title) => ({ id: `https://openalex.org/W${n}`, doi: `https://doi.org/10.1000/w.${n}`, title, publication_year: 2026, publication_date: today, type: 'article', cited_by_count: n, abstract_inverted_index: { Robotics: [0], helps: [1], people: [2] }, authorships: [{ author: { id: `https://openalex.org/A${n}`, display_name: 'Ada Smith' }, institutions: [{ id: 'https://openalex.org/I1', display_name: 'Athens University' }] }] });
const discovery = params => /openalex/.test(params.get('provider')) ? { results: [work(1, 'Robotics for people'), work(2, 'Robotics in practice')], meta: { count: 2 } } : {};

await withEylo('homecontrols', async ({ host, signIn }) => {
  for (const width of [1440, 390]) {
    let answers = 0;
    const tables = {
      projects: [entityRow(PROJECT, { title: 'Robotics', goal: 'robotics navigation', status: 'active' })],
      saved_papers: [entityRow(PAPER, { title: 'Saved robotics paper', year: 2025, source_id: 'W5' })],
      search_history: [entityRow(crypto.randomUUID(), { query: 'robotics' })],
      life_tasks: [entityRow(crypto.randomUUID(), { title: 'Read the paper', status: 'todo', due_date: today })],
    };
    const eyra = body => { answers += 1; return body.response_json_schema ? {} : 'Answer'; };
    const { page, context, errors } = await signIn({ width, tables, eyra, discovery });
    const home = () => page.locator('#home-title').waitFor();
    const goHome = async () => { await page.goto(`${host}/home`); await home(); await page.locator('.home-rows a').first().waitFor(); };
    await goHome();

    // Each inner link opens its own screen, and Back returns to Home.
    const links = await page.locator('main.eylo-home a[href^="/"]').evaluateAll(items => [...new Set(items.map(item => item.getAttribute('href')))]);
    assert.ok(links.length >= 9, `Home has its links: ${links.length}`);
    for (const href of links) {
      await page.locator(`main.eylo-home a[href="${href}"]`).first().click();
      await page.locator('#home-title').waitFor({ state: 'detached' });
      await page.locator('main h1, [role=dialog] h2').first().waitFor().catch(() => { throw new Error(`No title at ${href}`); });
      assert.equal(await page.getByText('Page not found').count(), 0, href);
      await page.goBack();
      await home();
      await page.locator('.home-rows a').first().waitFor();
    }

    // A search lives in the address: Home, Back, Forward and reload all work.
    const box = page.getByLabel('Research topic or question');
    await box.fill('robotics for people');
    await page.getByRole('button', { name: 'Search evidence' }).click();
    await page.getByText('Robotics for people').first().waitFor();
    assert.match(page.url(), /q=robotics\+for\+people/);
    await page.locator('#home-title').waitFor({ state: 'detached' });
    await page.waitForTimeout(800);
    const spent = answers;
    await page.locator('nav a[href="/home"]:visible').first().click();
    await home();
    assert.doesNotMatch(page.url(), /q=/);
    await page.goBack();
    await page.getByText('Robotics for people').first().waitFor();
    await page.goBack();
    await home();
    await page.goForward();
    // The search bar sits under the header at the top and stays there while reading.
    const gap = () => page.evaluate(() => Math.round(document.querySelector('main [aria-label="Back to dashboard"]').closest('.sticky').getBoundingClientRect().top - document.querySelector('header').getBoundingClientRect().bottom));
    assert.equal(await page.getByText(/Partial live retrieval|rate limited|AI interpretation are different/).count(), 0);
    await page.evaluate(() => scrollTo(0, 400));
    assert.ok(Math.abs(await gap()) <= 2, `The search bar stays under the header: ${await gap()}px`);
    await page.evaluate(() => scrollTo(0, 0));
    if (process.argv[2]) await page.screenshot({ path: `${process.argv[2]}-${width}.png` });
    await page.getByText('Robotics for people').first().waitFor();
    assert.equal(answers, spent, 'Going back and forward spends no EYRA answer');

    // The four modes.
    for (const [mode, button, url] of [['Compare studies', 'Open review workspace', /literature-review/], ['Start a project', 'Create project', /projects\?new=1/], ['Learn a topic', 'Explain with sources', /learn/]]) {
      await goHome();
      await page.getByRole('radio', { name: mode }).check();
      await page.getByRole('button', { name: button }).click();
      await page.waitForURL(url);
      await page.locator('main h1, [role=dialog] h2').first().waitFor();
    }
    // Both ways into EYRA carry the text along.
    await goHome();
    await box.fill('my own topic');
    await page.getByRole('button', { name: 'Ask in EYRA' }).click();
    const message = page.getByLabel('Message EYRA');
    await message.waitFor();
    assert.equal(await message.inputValue(), 'my own topic');
    await goHome();
    await page.getByRole('button', { name: 'What could weaken my argument?' }).click();
    await message.waitFor();
    assert.equal(await message.inputValue(), 'What could weaken my argument?');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

    // Every entry of the menus.
    if (width === 1440) {
      await goHome();
      await page.getByRole('button', { name: /^More/ }).click();
      const hrefs = where => page.locator(where).evaluateAll(items => items.map(item => item.getAttribute('href')));
      const menu = await hrefs('header a[href^="/"]');
      assert.ok(menu.length >= 10, `The menu has its entries: ${menu.length}`);
      await page.goto(`${host}/tools`);
      await page.locator('main a[href^="/"]').nth(20).waitFor();
      const entries = [...new Set([...menu, ...await hrefs('main a[href^="/"]')])];
      for (const href of entries) {
        await page.goto(host + href);
        await page.locator('main h1, main h2').first().waitFor().catch(() => { throw new Error(`No title at ${href}`); });
        assert.equal(await page.getByText('Page not found').count(), 0, href);
      }
      console.log(`  ${entries.length} menu and tool entries open`);
    }
    // The command center opens from the keyboard and its entries answer the mouse.
    await goHome();
    await page.keyboard.press('Control+k');
    await page.getByRole('dialog', { name: 'EYLO command center' }).getByRole('option', { name: 'Library', exact: true }).click();
    await page.waitForURL('**/library');
    // Search finds papers and people when signed in too, with saved matches on top.
    await page.goto(`${host}/search?q=robotics`);
    await page.getByRole('region', { name: 'Already in your EYLO' }).getByRole('link', { name: /Saved robotics paper/ }).waitFor();
    await page.getByText('Robotics for people').first().waitFor();
    assert.ok(await page.locator('#researchers').getByText('Ada Smith').count());
    // An empty calendar day starts an event on that day.
    await page.goto(`${host}/calendar`);
    await page.getByRole('button', { name: /^15, 0 events/ }).click();
    assert.match(await page.locator('input[type="datetime-local"]').first().inputValue(), /-15T09:00$/);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${width}px: ${links.length} links, search history, modes and EYRA from Home`);
  }
});

// The EYRA plate must never cover the search, at any window size or language.
import assert from 'node:assert/strict';
import { withEylo } from './fixtures/eylo-browser.mjs';

const shots = process.argv[2];
await withEylo('landing', async ({ host, signIn }) => {
  const { context } = await signIn();
  for (const language of ['en', 'el', 'de']) {
    const visitor = await context.browser().newContext();
    const page = await visitor.newPage();
    await visitor.route('https://eylo-landing-fixture.supabase.co/**', route => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }));
    await page.addInitScript(value => localStorage.setItem('eylo_prefs', JSON.stringify({ language: value })), language);
    for (const [width, height] of [[360, 740], [768, 1024], [1024, 768], [1040, 992], [1180, 820], [1280, 720], [1440, 900], [1920, 1080], [2560, 1300]]) {
      await page.setViewportSize({ width, height });
      await page.goto(host);
      await page.locator('.convergence-mark img').waitFor();
      await page.evaluate(() => document.fonts.ready);
      const overlap = await page.evaluate(() => {
        const plate = document.querySelector('.convergence-mark').getBoundingClientRect();
        return ['.stage-search', '#public-query-notice', '.stage-hero h1'].filter(selector => {
          const element = document.querySelector(selector), range = document.createRange();
          range.selectNodeContents(element);
          return [element.matches('form') ? element.getBoundingClientRect() : range.getBoundingClientRect()].some(box => box.right > plate.left && box.left < plate.right && box.bottom > plate.top && box.top < plate.bottom);
        });
      });
      assert.deepEqual(overlap, [], `${language} ${width}x${height}`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `No overflow at ${width}`);
      if (shots && language !== 'de' && [1040, 1440].includes(width)) await page.screenshot({ path: `${shots}-${language}-${width}.png` });
    }
    await visitor.close();
  }
  await context.close();
  console.log('PASS landing: nothing is covered in 3 languages and 9 window sizes');
});

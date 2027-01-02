// Every setting must change something a person can see, and survive a reload.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { withEylo } from './fixtures/eylo-browser.mjs';

const shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });
const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };

await withEylo('settings', async ({ host, signIn }) => {
  const { page, context, errors } = await signIn({ width: 1440 });
  const open = async section => {
    await page.goto(`${host}/settings`);
    await page.getByRole('button', { name: section, exact: true }).click();
  };
  const token = name => page.evaluate(key => getComputedStyle(document.querySelector('.premium-settings-page')).getPropertyValue(key).trim(), name);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('eylo_prefs')));
  // WCAG contrast of white or ink text on the main button, and of the colour on the page.
  const contrast = () => page.evaluate(() => {
    const parts = key => getComputedStyle(document.querySelector('.premium-settings-page')).getPropertyValue(key).trim().split(/\s+/).map(parseFloat);
    const light = ([h, s, l]) => { s /= 100; l /= 100; const f = n => { const k = (n + h / 30) % 12, c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(0) + .7152 * f(8) + .0722 * f(4); };
    const ratio = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
    return { button: ratio(parts('--primary'), parts('--primary-foreground')), page: ratio(parts('--primary'), parts('--background')), text: ratio(parts('--foreground'), parts('--background')), muted: ratio(parts('--muted-foreground'), parts('--card')) };
  });

  for (const theme of ['Light', 'Dark']) {
    await open('Theme & Display');
    await page.getByRole('button', { name: new RegExp(`^${theme}`) }).click();
    await page.waitForFunction(name => document.documentElement.classList.contains(name), theme.toLowerCase());
    const seen = new Set();
    for (const accent of ['Blue', 'Purple', 'Teal', 'Green', 'Orange', 'Red']) {
      await page.getByRole('button', { name: accent, exact: true }).click();
      seen.add(await token('--primary'));
      const { button, page: onPage } = await contrast();
      assert.ok(button >= 4.5 && onPage >= 4.5, `${accent} is readable on ${theme}: ${button.toFixed(1)}, ${onPage.toFixed(1)}`);
      if (accent === 'Purple') await shot(page, `purple-${theme.toLowerCase()}`);
    }
    assert.equal(seen.size, 6, `Each accent changes ${theme} pages`);
    await page.reload();
    assert.equal((await saved()).accent, 'red');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.accent), 'red', 'The colour is applied after a reload');
    await open('Theme & Display');
    await page.getByRole('button', { name: 'Blue', exact: true }).click();

    await open('Accessibility');
    const before = { background: await token('--background'), muted: await token('--muted-foreground'), size: await page.evaluate(() => getComputedStyle(document.documentElement).fontSize) };
    const mode = name => page.getByRole('button', { name: new RegExp(`^${name}`) }).click();
    await mode('Comfort Mode');
    assert.notEqual(await token('--background'), before.background);
    const soft = await contrast();
    assert.ok(soft.text >= 7 && soft.muted >= 4.5, `Comfort stays readable on ${theme}: ${soft.text.toFixed(1)}, ${soft.muted.toFixed(1)}`);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).filter), 'none', 'No filter over the whole page');
    await shot(page, `comfort-${theme.toLowerCase()}`);
    await mode('High Contrast');
    assert.notEqual(await token('--muted-foreground'), before.muted);
    await mode('High Contrast'); await mode('Comfort Mode');
    await mode('Large Text');
    assert.ok(parseFloat(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)) > parseFloat(before.size));
    await mode('Large Text');
    const line = () => page.locator('main p.text-xs').first().evaluate(item => [getComputedStyle(item).lineHeight, getComputedStyle(item).fontSize].map(parseFloat));
    const [lineBefore, sizeBefore] = await line();
    await mode('Reading Mode');
    const [lineAfter, sizeAfter] = await line();
    assert.ok(lineAfter > lineBefore && sizeAfter > sizeBefore, 'Reading gives more room');
    await mode('Reading Mode');
  }

  const bell = page.getByRole('button', { name: /notifications/i }).and(page.locator('header button'));
  assert.ok(await bell.first().isVisible());
  await page.getByRole('button', { name: /^Focus Mode/ }).click();
  assert.equal(await bell.first().isVisible(), false, 'Focus hides alerts');
  await page.goto(`${host}/home`);
  await page.locator('.home-stage').waitFor();
  assert.equal(await page.locator('.home-eyra').isVisible(), false, 'Focus hides suggestions');
  await shot(page, 'focus-home');
  await open('Accessibility');
  await page.getByRole('button', { name: /^Focus Mode/ }).click();

  await open('AI Preferences');
  await page.getByRole('button', { name: /^Concise/ }).click();
  await page.getByRole('switch', { name: 'Activity personalization' }).click();
  await open('Voice Settings');
  await page.getByRole('button', { name: /^Academic/ }).click();
  assert.equal(await page.getByText('processed locally').count(), 0);
  await page.reload();
  const choice = await saved();
  assert.deepEqual([choice.ai_response_style, choice.data_personalization, choice.voice_style], ['concise', false, 'academic']);

  await open('Language');
  await page.getByRole('button', { name: /^Ελληνικά/ }).click();
  await page.getByRole('heading', { level: 1, name: 'Ρυθμίσεις' }).waitFor();
  for (const section of ['Προφίλ', 'Γλώσσα', 'Θέμα και εμφάνιση', 'Προσβασιμότητα']) await page.getByRole('button', { name: section, exact: true }).waitFor();
  await page.getByRole('button', { name: 'Προσβασιμότητα', exact: true }).click();
  await page.getByText('Λειτουργία συγκέντρωσης').waitFor();
  const english = await page.locator('main').evaluate(main => main.innerText.split('\n').filter(line => /[A-Za-z]{4,}/.test(line) && !/EYLO|EYRA/.test(line)));
  assert.deepEqual(english, [], 'The Accessibility section is fully Greek');
  await shot(page, 'greek');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(errors, []);
  await context.close();
  console.log('PASS settings: 6 colours, 2 themes, 5 accessibility modes, EYRA style, voice, personalization, language');
});

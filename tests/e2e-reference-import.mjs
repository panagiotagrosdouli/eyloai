// Import from Zotero, tag, filter, cite and export to LaTeX and print.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { withEylo } from './fixtures/eylo-browser.mjs';

const bib = '@article{a, title={Sleep and memory}, author={Smith, Jane and Doe, John}, journal={Journal of Examples}, year={2021}, volume={12}}\n@article{b, title={Second study}, author={Lind, Maja}, journal={Example Letters}, year={2020}}\n@article{c, title={Left out}, author={Ito, Ren}, year={2019}}';
await withEylo('import', async ({ host, signIn }) => {
  for (const [width, locale] of [[1440, 'en'], [390, 'el']]) {
    const tables = {};
    const { page, context, errors, writes } = await signIn({ width, locale, tables });
    const el = locale === 'el';
    await page.goto(`${host}/library`);
    await page.locator('input[type=file][accept*=".bib"]').setInputFiles({ name: 'zotero.bib', mimeType: 'application/x-bibtex', buffer: Buffer.from(bib) });
    await page.getByText(el ? 'Βρέθηκαν 3 αναφορές' : '3 references found').waitFor();
    assert.equal(writes.length, 0, 'Reading a file saves nothing');
    await page.getByRole('checkbox', { name: /Left out/ }).uncheck();
    await page.getByRole('button', { name: el ? 'Αποθήκευση 2 στη Βιβλιοθήκη' : 'Save 2 to Library' }).click();
    await page.getByRole('button', { name: el ? 'Προσθήκη ετικέτας' : 'Add tag' }).first().waitFor();
    assert.deepEqual(tables.saved_papers.map(item => item.data.title).sort(), ['Second study', 'Sleep and memory']);
    const card = page.locator('.premium-publication-card').filter({ hasText: 'Sleep and memory' });
    await card.getByRole('button', { name: el ? 'Προσθήκη ετικέτας' : 'Add tag' }).click();
    await card.getByRole('textbox').fill('thesis');
    await card.getByRole('textbox').press('Enter');
    await page.getByLabel(el ? 'Φίλτρο ετικέτας' : 'Filter by tag').selectOption('thesis');
    await page.locator('.premium-publication-card').filter({ hasText: 'Second study' }).waitFor({ state: 'detached' });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No horizontal overflow');

    await page.goto(`${host}/documents/new?template=paper`);
    const tools = page.getByRole('region', { name: el ? 'Παραπομπές και βιβλιογραφία' : 'Citations and references' });
    await tools.getByRole('button', { name: el ? 'Παράθεση Sleep and memory' : 'Cite Sleep and memory' }).click();
    await tools.getByLabel(el ? 'Στυλ παραπομπών' : 'Citation style').selectOption('nature');
    await tools.getByText('Smith, J. & Doe, J. Sleep and memory.', { exact: false }).waitFor();
    const downloads = [];
    page.on('download', file => downloads.push(file));
    await tools.getByRole('button', { name: 'LaTeX' }).click();
    await page.waitForFunction(() => true); for (let wait = 0; downloads.length < 2 && wait < 50; wait += 1) await page.waitForTimeout(100);
    assert.deepEqual(downloads.map(file => file.suggestedFilename()).sort(), ['Untitled-paper.bib', 'Untitled-paper.tex']);
    assert.match(await readFile(await downloads.find(file => file.suggestedFilename().endsWith('.tex')).path(), 'utf8'), /\\citep\{smith2021-[0-9a-f]{8}\}/);
    await page.evaluate(() => { new MutationObserver(list => { for (const item of list) for (const node of item.addedNodes) if (node.tagName === 'IFRAME') node.addEventListener('load', () => { window.__printed = node.contentDocument.body.innerText; node.contentWindow.print = () => {}; }, true); }).observe(document.body, { childList: true }); });
    await tools.getByRole('button', { name: el ? 'Εκτύπωση ή αποθήκευση PDF' : 'Print or save as PDF' }).click();
    await page.waitForFunction(() => /References/.test(window.__printed || ''));
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${width}px ${locale}: import, tags, LaTeX and print`);
  }
});

// Real PDFs, real text extraction, real OCR. Only accounts and the AI are fixtures.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { withEylo } from './fixtures/eylo-browser.mjs';

const shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });
const pdf = name => new URL(`./fixtures/pdf/${name}.pdf`, import.meta.url).pathname;
const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const stated = (text, page, quote) => ({ text, basis: 'stated', page, quote });

await withEylo('pdf', async ({ host, signIn }) => {
  for (const [width, locale] of [[1440, 'en'], [390, 'el']]) {
    const prompts = [];
    const eyra = body => {
      prompts.push(body);
      assert.notEqual(body.enable_project_tools, true);
      if (body.response_json_schema.properties.terms) return { terms: ['participants', 'recruited', 'adults', 'sample', 'clinics'] };
      if (body.response_json_schema.properties.sample) {
        const b = body.prompt.includes('Sleep training and memory') || body.prompt.includes('128 adults');
        return { question: [], methods: b ? [stated('Randomized trial', 1, 'In this randomized trial, 128 adults were assigned to sleep training or usual care.')] : [stated('Prospective cohort', 1, 'We ran a prospective cohort study and fitted linear mixed models adjusted for age, sex and education.')],
          sample: b ? [stated('128 adults', 1, '128 adults were assigned to sleep training or usual care.')] : [stated('412 adults', 1, 'The final sample included 412 adults aged 60 to 88 years.')], findings: [], claims: [], limitations: [] };
      }
      return { answered: true, points: [
        stated('412 adults took part.', 9, 'The final sample included 412 adults aged 60 to 88 years.'),
        stated('The effect was large.', 2, 'The effect was extremely large across every clinic we studied.'),
        { text: 'City life may matter.', basis: 'hypothesis', page: 0, quote: '' },
      ] };
    };
    const { page, context, errors, writes } = await signIn({ width, eyra, locale });
    const el = locale === 'el';
    await page.goto(`${host}/pdf`);
    await page.getByRole('heading', { level: 1, name: el ? 'Ρώτησε τα PDF σου' : 'Ask your PDFs' }).waitFor();
    await shot(page, `empty-${width}`);
    const input = page.locator('input[type=file][accept*=pdf]');
    await input.setInputFiles({ name: 'not.pdf', mimeType: 'application/pdf', buffer: Buffer.from('<html>no</html>') });
    await page.getByRole('alert').getByText(el ? 'Το αρχείο δεν είναι PDF.' : 'This file is not a PDF.').waitFor();
    await input.setInputFiles(pdf('study-a'));
    const question = page.getByLabel(el ? 'Η ερώτησή σου' : 'Your question');
    await question.waitFor();
    assert.equal(writes.length, 0, 'Opening a PDF stores nothing');
    await question.fill(el ? 'Πόσα άτομα συμμετείχαν;' : 'How many adults took part?');
    await page.getByRole('button', { name: el ? 'Ρώτησε' : 'Ask', exact: true }).last().click();
    await page.getByText(el ? 'Η παράθεση βρέθηκε' : 'Quote found', { exact: true }).waitFor();
    await page.getByText(el ? 'Δεν βρέθηκε στο PDF' : 'Not found in the PDF', { exact: true }).waitFor();
    await page.getByText(el ? 'Υπόθεση' : 'Hypothesis', { exact: true }).waitFor();
    assert.equal(await page.getByText('extremely large').count(), 0, 'An invented quotation is not shown as a quotation');
    assert.ok(prompts.at(-1).prompt.length <= 24_000 && /\[page \d\].*412 adults/s.test(prompts.at(-1).prompt), 'The passage with the answer was sent');
    if (el) assert.ok(prompts[0].response_json_schema.properties.terms || prompts.length === 1, 'A Greek question is matched to an English paper');
    const link = page.getByRole('button', { name: el ? /Δες τη σελίδα \d/ : /Show on page \d/ }).first();
    assert.doesNotMatch(await link.innerText(), /9/, 'The wrong page number was corrected');
    await link.click();
    await page.locator('[data-quote-mark]').first().waitFor();
    assert.ok(await page.locator('[data-quote-mark]').count() >= 1, 'The quotation is marked on the page');
    await page.waitForTimeout(600);
    await shot(page, `answer-${width}`);
    await page.getByRole('button', { name: el ? 'Αποθήκευση στις Σημειώσεις' : 'Save to Notes' }).click();
    await page.getByText(el ? 'Αποθηκεύτηκε στις Σημειώσεις' : 'Saved to Notes').waitFor();
    assert.equal(writes.filter(item => item.table === 'notes').length, 1);
    assert.match(JSON.stringify(writes.find(item => item.table === 'notes')), /412 adults took part/);

    await page.getByRole('button', { name: el ? 'Βασικά σημεία' : 'Key points', exact: true }).click();
    await page.getByRole('button', { name: el ? 'Βρες τα βασικά σημεία' : 'Find the key points' }).click();
    await page.getByText('Prospective cohort', { exact: true }).waitFor();
    await input.setInputFiles(pdf('study-b'));
    await page.getByRole('button', { name: /Close study-b|Κλείσιμο study-b/ }).first().waitFor();
    await page.getByRole('button', { name: el ? 'Βρες τα βασικά σημεία' : 'Find the key points' }).click();
    await page.getByText('Randomized trial', { exact: true }).waitFor();
    await page.getByRole('button', { name: el ? 'Σύγκριση' : 'Compare', exact: true }).click();
    await page.getByRole('cell', { name: /412 adults/ }).waitFor();
    await page.getByRole('cell', { name: /128 adults/ }).waitFor();
    await shot(page, `compare-${width}`);
    const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /CSV/ }).click()]);
    assert.match(await readFile(await csv.path(), 'utf8'), /412 adults \[quoted, p\. \d\]/);
    const [word] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Word/ }).click()]);
    assert.equal((await readFile(await word.path())).subarray(0, 2).toString(), 'PK');

    await input.setInputFiles(pdf('scan'));
    await page.getByRole('button', { name: el ? 'Διάβασέ τες με OCR' : 'Read them with OCR' }).click();
    await page.getByText(el ? /Σελίδες που διάβασε το OCR: 1/ : /Pages read with OCR: 1/).waitFor({ timeout: 90_000 });
    await page.getByRole('button', { name: el ? 'Ρώτησε' : 'Ask', exact: true }).first().click();
    await question.fill(el ? 'Πού έγινε η έρευνα;' : 'How many students?');
    await page.getByRole('button', { name: el ? 'Ρώτησε' : 'Ask', exact: true }).last().click();
    await page.getByText(el ? 'Υπόθεση' : 'Hypothesis', { exact: true }).waitFor();
    assert.match(prompts.at(-1).prompt, /356 students/, 'English text was recognised');
    assert.match(prompts.at(-1).prompt, /σχολεία|έρευνα/, 'Greek text was recognised');
    await shot(page, `ocr-${width}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No horizontal overflow');
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${width}px ${locale}: page quotes checked, invented quote refused, comparison, OCR in two languages`);
  }
});

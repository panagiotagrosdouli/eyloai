// The whole path in a real browser: question, papers, PDF, checked statements,
// draft, export, project. Only the account, the indexes and the AI are fixtures.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { withEylo } from './fixtures/eylo-browser.mjs';

const shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });
const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: name.includes('390') }); };
const pdf = name => new URL(`./fixtures/pdf/${name}.pdf`, import.meta.url).pathname;
const SLEEP = 'Longer sleep was associated with better memory recall after one week in healthy adults.';
const AGAINST = 'We found no association between sleep duration and memory recall after one week.';
const record = (n, title, abstractText, extra = {}) => ({ id: `PMC${n}`, source: 'MED', pmid: String(n), doi: `10.1000/sleep.${n}`, title, authorString: n === 1 ? 'Smith A, Jones B.' : 'Lee C.', pubYear: String(n > 2 ? 2005 + n : 2020 + n), journalTitle: 'Sleep', citedByCount: n, isOpenAccess: 'N', abstractText, ...extra });
const results = [record(1, 'Sleep and memory in healthy adults', `We followed 120 adults for a year. ${SLEEP}`, { isOpenAccess: 'Y' }), record(2, 'Sleep duration and memory recall: a trial', `In a trial of 90 adults we measured sleep. ${AGAINST}`), record(3, 'Sleep and memory in adults: study record', '')]
  .concat(Array.from({ length: 10 }, (_, index) => record(index + 4, `Sleep and memory in adults, cohort ${index + 4}`, `This cohort examined sleep and memory in adults over ${index + 2} years of follow-up in several clinics.`)));
const openAlex = { results: [{ id: 'https://openalex.org/W77', doi: 'https://doi.org/10.1000/sleep.1', title: 'Sleep and memory in healthy adults', publication_year: 2021, type: 'article', open_access: { is_oa: true }, authorships: [{ author: { id: 'https://openalex.org/A7', display_name: 'Ada Smith' }, institutions: [{ id: 'https://openalex.org/I7', display_name: 'Athens University' }] }, { author: { id: 'https://openalex.org/A8', display_name: 'Ben Jones' }, institutions: [] }] }], meta: { count: 1 } };
const discovery = params => /openalex/.test(params.get('provider')) ? openAlex : params.get('provider') === 'europe_pmc' ? { resultList: { result: params.get('dois') ? [] : results }, hitCount: results.length } : {};
const source = (prompt, title) => new RegExp(`\\[(S\\d+)\\] "${title}`).exec(prompt)?.[1];

await withEylo('canvas', async ({ host, signIn }) => {
  for (const [width, locale] of [[1440, 'en'], [390, 'el']]) {
    const el = locale === 'el', say = (en, greek) => el ? greek : en, prompts = [];
    const eyra = body => {
      prompts.push(body);
      assert.notEqual(body.enable_project_tools, true);
      const one = source(body.prompt, 'Sleep and memory in healthy'), two = source(body.prompt, 'Sleep duration'), file = source(body.prompt, 'study-a') || source(body.prompt, 'Urban');
      const good = { source: one, relation: 'supports', quote: SLEEP, page: 0 };
      if (body.response_json_schema.properties.answered) return { answered: true, claims: [{ text: 'One study followed 120 adults.', strength: 'full', evidence: [{ source: one, relation: 'supports', quote: 'We followed 120 adults for a year.', page: 0 }] }] };
      return { themes: [{ title: 'Recall', claims: [
        { text: 'Longer sleep goes with better recall.', strength: 'full', evidence: [good] },
        { text: 'The effect of sleep is settled.', strength: 'full', evidence: [good, { source: two, relation: 'contradicts', quote: AGAINST, page: 0 }] },
        { text: 'Sleep doubles memory.', strength: 'full', evidence: [{ source: one, relation: 'supports', quote: 'Sleep doubled memory in every adult we measured.', page: 0 }] },
      ] }, ...(file ? [{ title: 'Sample', claims: [{ text: 'The cohort had 412 adults.', strength: 'full', evidence: [{ source: file, relation: 'supports', quote: 'The final sample included 412 adults aged 60 to 88 years.', page: 9 }] }] }] : [])],
      gaps: [{ text: 'Children were not studied.', sources: [one] }, { text: 'An invented gap.', sources: ['S99'] }] };
    };
    const { page, context, errors, writes } = await signIn({ width, eyra, discovery, locale });

    // A visitor: search and read without an account, and take the work along.
    const visitor = await context.browser().newContext({ viewport: { width, height: 900 } });
    await visitor.route('**/api/discovery?**', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(discovery(new URL(route.request().url()).searchParams)) }));
    await visitor.route('https://eylo-canvas-fixture.supabase.co/**', route => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }));
    const open = await visitor.newPage();
    await open.addInitScript(language => localStorage.setItem('eylo_prefs', JSON.stringify({ language })), locale);
    await open.goto(`${host}/canvas?q=${encodeURIComponent('sleep memory adults')}`);
    await open.getByRole('checkbox', { name: /Sleep and memory in healthy adults/ }).check();
    await open.getByText(say(/Showing 10 of 13/, /Βλέπεις 10 από 13/)).waitFor();
    await open.getByText(say('Sign in to let EYRA review', 'Συνδέσου για να κάνει η EYRA'), { exact: false }).waitFor();
    assert.equal(await open.getByRole('button', { name: say('Review these papers', 'Ανασκόπηση των άρθρων') }).count(), 0, 'A visitor is not offered a button that cannot work');
    await open.getByRole('button', { name: say('Read', 'Διάβασε'), exact: true }).first().click();
    await open.locator('.canvas-abstract').waitFor();
    assert.match(await open.evaluate(() => sessionStorage.getItem('eylo-canvas-guest')), /Sleep and memory in healthy adults/);
    assert.ok(await open.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No horizontal overflow for a visitor');
    await shot(open, `guest-${width}`);
    const carried = await open.evaluate(() => sessionStorage.getItem('eylo-canvas-guest'));
    await visitor.close();
    await page.evaluate(value => sessionStorage.setItem('eylo-canvas-guest', value), carried);
    await page.goto(`${host}/research-canvas`);
    await page.getByRole('checkbox', { name: /Sleep and memory in healthy adults/ }).waitFor();
    assert.equal(await page.getByRole('checkbox', { name: /Sleep and memory in healthy adults/ }).isChecked(), true, 'Work begun before signing in continues');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('eylo-canvas-guest')), null);

    // Papers.
    await page.getByLabel(say('Your research question', 'Το ερευνητικό σου ερώτημα')).fill(say('Does sleep improve memory in adults?', 'Βελτιώνει ο ύπνος τη μνήμη στους ενήλικες;'));
    await page.getByRole('button', { name: say('Find papers', 'Βρες άρθρα') }).click();
    await page.getByRole('button', { name: say(/Show all/, /Δείξε και/) }).click();
    await page.getByRole('checkbox', { name: /cohort 13/ }).waitFor();
    await page.getByRole('checkbox', { name: /Sleep duration and memory recall/ }).check();
    await page.getByRole('checkbox', { name: /study record/ }).check();
    await page.getByText(say('EYRA will read 2 of your 3', 'Η EYRA θα διαβάσει 2 από τα 3'), { exact: false }).waitFor();
    await page.locator('.canvas-add input').setInputFiles({ name: 'no.pdf', mimeType: 'application/pdf', buffer: Buffer.from('<html>') });
    await page.getByRole('alert').getByText(say('This file is not a PDF.', 'Το αρχείο δεν είναι PDF.')).waitFor();
    await page.locator('.canvas-add input').setInputFiles(pdf('study-a'));
    await page.getByText(say('EYRA will read 3 of your 4', 'Η EYRA θα διαβάσει 3 από τα 4'), { exact: false }).waitFor();
    await page.locator('.canvas-add input').setInputFiles({ name: 'zotero.ris', mimeType: 'text/plain', buffer: Buffer.from('TY  - JOUR\nTI  - My Zotero paper on naps\nAU  - Brown, Dan\nPY  - 2019\nER  - \n') });
    await page.getByText('My Zotero paper on naps').waitFor();
    assert.equal(writes.length, 0, 'Searching and opening files stores nothing');

    // Review: the quotation decides, not the model.
    await page.getByRole('button', { name: say('Review these papers', 'Ανασκόπηση των άρθρων') }).click();
    const claim = text => page.locator('.canvas-claim').filter({ hasText: text });
    await claim('Longer sleep goes').getByText(say('Supported', 'Τεκμηριώνεται'), { exact: true }).waitFor();
    await claim('is settled').getByText(say('Sources disagree', 'Οι πηγές διαφωνούν')).waitFor();
    await claim('Sleep doubles').getByText(say('Not enough evidence', 'Ανεπαρκής τεκμηρίωση')).waitFor();
    assert.equal(await page.getByText('Sleep doubled memory').count(), 0, 'An invented quotation is never shown');
    assert.equal(await page.getByText('An invented gap').count(), 0);
    assert.ok(prompts.at(-1).prompt.length <= 24_000);
    await claim('Longer sleep goes').locator('.canvas-evidence').click();
    assert.equal(await page.locator('.canvas-abstract mark').innerText(), SLEEP.replace(/\.$/, ''));
    await shot(page, `review-${width}`);
    await claim('412 adults').locator('.canvas-evidence').click();
    await page.locator('[data-quote-mark]').first().waitFor();
    assert.doesNotMatch(await claim('412 adults').locator('.canvas-evidence').innerText(), /9$/, 'The wrong page number was corrected');
    await page.waitForTimeout(500);
    await shot(page, `pdf-${width}`);

    // A question to the same sources, added to the review.
    await page.getByLabel(say('Ask about these papers', 'Ρώτησε για αυτά τα άρθρα')).fill('How many adults?');
    await page.getByRole('button', { name: say('Ask the papers', 'Ρώτησε τα άρθρα') }).click();
    await page.getByRole('button', { name: say('Add to review', 'Βάλ’ το στην ανασκόπηση') }).click();

    // Comparison and draft.
    const tab = name => page.locator('.canvas-views').getByRole('button', { name, exact: true });
    await tab(say('Compare', 'Σύγκριση')).click();
    await page.locator('.evidence-table').waitFor();
    await tab(say('Researchers', 'Ερευνητές')).click();
    await page.locator('.canvas-people').getByText('Ada Smith').waitFor();
    await page.locator('.canvas-people').getByText('Athens University').waitFor();
    await shot(page, `people-${width}`);
    await tab(say('Draft', 'Προσχέδιο')).click();
    await page.getByRole('button', { name: say('Write the draft', 'Γράψε το προσχέδιο') }).click();
    const text = page.locator('.canvas-draft-text');
    await text.waitFor();
    assert.match(await text.innerText(), /Smith (?:&|and) Jones, 2021/);
    assert.match(await text.innerText(), /p\. \d/);
    assert.doesNotMatch(await text.innerText(), /\[@|Sleep doubles/);
    await shot(page, `draft-${width}`);
    await page.getByRole('button', { name: say('Edit', 'Επεξεργασία'), exact: true }).click();
    const editor = page.getByLabel(say('Draft text', 'Κείμενο προσχεδίου'));
    await editor.fill(`${await editor.inputValue()}\n\nMy own sentence.`);
    await page.getByRole('button', { name: say('Write it again', 'Γράψ’ το ξανά') }).click();
    await page.getByRole('button', { name: say('Restore my previous draft', 'Επαναφορά του προηγούμενου') }).click();
    await text.getByText('My own sentence.').waitFor();

    // Export keeps the citations.
    const file = async name => { const [item] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name, exact: true }).click()]); return readFile(await item.path()); };
    assert.equal((await file('Word')).subarray(0, 2).toString(), 'PK');
    assert.match((await file('Markdown')).toString(), /2021[\s\S]*My own sentence[\s\S]*10\.1000\/sleep\.1/);
    assert.match((await file('BibTeX')).toString(), /10\.1000\/sleep\.1/);
    assert.match((await file('Zotero (RIS)')).toString(), /TY {2}- [\s\S]*10\.1000\/sleep\.1/);

    // Save, and open again.
    await page.getByLabel(say('Notes', 'Σημειώσεις'), { exact: true }).fill('Check the trial');
    await page.getByRole('button', { name: say('Save', 'Αποθήκευση'), exact: true }).click();
    await page.getByText(say('Only you can see it.', 'Το βλέπεις μόνο εσύ.'), { exact: false }).waitFor();
    assert.equal(writes.filter(item => item.table === 'projects' && item.method === 'POST').length, 1);
    assert.doesNotMatch(JSON.stringify(writes), /The final sample included 412 adults aged[\s\S]{400}linear mixed models/, 'The PDF text is not stored');
    assert.equal(writes.filter(item => item.table === 'saved_papers').length, 4);
    await page.reload();
    await text.getByText('My own sentence.').waitFor();
    await claim('412 adults').locator('.canvas-evidence').click();
    await page.getByText(say('Add the PDF again', 'Πρόσθεσε ξανά το PDF'), { exact: false }).waitFor();
    assert.equal(await page.getByLabel(say('Notes', 'Σημειώσεις'), { exact: true }).inputValue(), 'Check the trial');
    await page.getByLabel(say('Notes', 'Σημειώσεις'), { exact: true }).fill('Check the trial again');
    await page.getByRole('button', { name: say('Save', 'Αποθήκευση'), exact: true }).click();
    await page.getByText(say('Only you can see it.', 'Το βλέπεις μόνο εσύ.'), { exact: false }).waitFor();
    assert.equal(writes.filter(item => item.table === 'projects' && item.method === 'POST').length, 1, 'The second save updates the same project');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No horizontal overflow');
    const small = await page.evaluate(() => [...document.querySelectorAll('.research-canvas button, .research-canvas select')].filter(item => item.offsetParent && item.offsetHeight < 32).map(item => item.textContent));
    assert.deepEqual(small.filter(item => !/\(/.test(item)), [], 'Controls are large enough to tap');
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${width}px ${locale}: visitor, papers, PDF, checked review, draft, export, project`);
  }
});

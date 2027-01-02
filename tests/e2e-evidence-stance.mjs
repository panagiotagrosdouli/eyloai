// A claim, papers from an index, and only sentences that are really there.
import assert from 'node:assert/strict';
import { withEylo } from './fixtures/eylo-browser.mjs';

const shots = process.argv[2];
const invert = text => text.split(' ').reduce((index, word, position) => ({ ...index, [word]: [...(index[word] || []), position] }), {});
const filler = 'We followed adults living at home for two years and tested their sleep and memory every six months with standard tasks.';
const work = (id, title, finding, extra = {}) => ({ id: `https://openalex.org/${id}`, doi: `https://doi.org/10.5555/${id.toLowerCase()}`, title, type: 'article', publication_year: 2022, cited_by_count: 9, relevance_score: 50, authorships: [{ author: { id: 'https://openalex.org/A1', display_name: 'Jane Smith' } }], primary_location: { source: { display_name: 'Example Journal' } }, abstract_inverted_index: invert(`${filler} ${finding}`), ...extra });
const S = 'Memory scores were lower after poor sleep in every group.', C = 'Memory scores did not differ between good and poor sleepers.';
await withEylo('stance', async ({ host, signIn }) => {
  for (const [width, locale] of [[1440, 'en'], [390, 'el']]) {
    const el = locale === 'el', queries = [];
    const eyra = body => {
      if (body.response_json_schema.properties.terms) return { terms: ['sleep', 'memory', 'adults'] };
      const ids = JSON.parse(/Papers: (\[.*\])$/s.exec(body.prompt)[1]);
      return { papers: ids.map(item => /lower/.test(item.abstract) ? { id: item.id, stance: 'supports', quote: S, reason: 'Lower scores.' } : /did not differ/.test(item.abstract) ? { id: item.id, stance: 'contradicts', quote: C, reason: 'No difference.' } : { id: item.id, stance: 'supports', quote: 'Poor sleep clearly destroys memory in older people.', reason: 'Invented.' }) };
    };
    const discovery = query => { queries.push(query.get('q')); return query.get('provider') === 'openalex_works' ? { meta: { count: 3 }, results: [work('W1', 'Sleep and memory in adults', S), work('W2', 'Sleep and memory: a null result', C), work('W3', 'Poor sleep and memory in adults: a protocol', 'This paper describes the plan of the study.')] } : query.get('provider') === 'europe_pmc' ? { resultList: { result: [] } } : query.get('provider') === 'crossref' ? { message: { items: [] } } : { data: [], results: [] }; };
    const { page, context, errors, writes } = await signIn({ width, locale, eyra, discovery });
    await page.goto(`${host}/evidence-check`);
    await page.getByLabel(el ? 'Ισχυρισμός' : 'Claim').fill(el ? 'Ο κακός ύπνος μειώνει τη μνήμη' : 'Poor sleep lowers memory in adults');
    await page.getByRole('button', { name: el ? 'Έλεγξε τα στοιχεία' : 'Check the evidence' }).click();
    await page.getByText(el ? 'Άρθρα που διαβάστηκαν: 3. Στηρίζουν τον ισχυρισμό: 1. Τον αντικρούουν: 1.' : 'Papers read: 3. Support the claim: 1. Contradict it: 1.').waitFor().catch(async error => { console.error(await page.locator('main').innerText()); throw error; });
    await page.getByRole('blockquote').getByText(S).waitFor();
    await page.getByRole('blockquote').getByText(C).waitFor();
    assert.equal(await page.getByText('Poor sleep clearly destroys').count(), 0, 'An invented sentence is never shown');
    await page.getByText(el ? /καμία πρόταση της περίληψης/ : /no sentence in the abstract shows it/).waitFor();
    if (el) assert.ok(queries.every(query => /sleep/.test(query)), 'A Greek claim is searched in English');
    assert.equal(writes.length, 0);
    await page.getByRole('button', { name: el ? 'Αποθήκευση άρθρου' : 'Save paper' }).first().click();
    await page.getByRole('button', { name: el ? 'Αποθηκεύτηκε' : 'Saved', exact: true }).waitFor();
    await page.getByRole('button', { name: el ? 'Αποθήκευση στις Σημειώσεις' : 'Save to Notes' }).click();
    await page.getByText(el ? 'Αποθηκεύτηκε στις Σημειώσεις' : 'Saved to Notes').waitFor();
    assert.deepEqual(writes.map(item => item.table), ['saved_papers', 'notes']);
    if (shots) { await page.mouse.move(0, 0); await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: `${shots}/stance-${width}.png`, fullPage: true }); }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No horizontal overflow');
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${width}px ${locale}: support, contradiction, invented sentence refused, saved on request`);
  }
});

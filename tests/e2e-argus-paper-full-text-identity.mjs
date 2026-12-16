// Real browser companion to the core Node regression. No network or provider requests.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const source = await readFile(new URL('../src/lib/paper-full-text.mjs', import.meta.url), 'utf8');
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
try {
  const page = await browser.newPage();
  const results = await page.evaluate(async code => {
    const { verifiedPmcArticleBody } = await import('data:text/javascript;charset=utf-8,' + encodeURIComponent(code));
    const article = (id, prefix = '') => '<' + prefix + 'article><' + prefix + 'front><' + prefix + 'article-meta><' + prefix + 'article-id pub-id-type="pmc">' + id + '</' + prefix + 'article-id></' + prefix + 'article-meta></' + prefix + 'front><' + prefix + 'body>Study ' + id + '</' + prefix + 'body></' + prefix + 'article>';
    const cases = [
      ['matching article', article('12345'), true],
      ['wrong identity', article('99999'), false],
      ['two plain articles', '<article-set>' + article('12345') + article('99999') + '</article-set>', false],
      ['mixed-prefix articles', '<article-set xmlns:j="urn:synthetic:jats">' + article('12345') + article('99999', 'j:') + '</article-set>', false],
    ];
    return cases.map(([name, xml, expected]) => {
      const doc = new DOMParser().parseFromString(xml, 'application/xml');
      let body = null, error = null;
      try { body = verifiedPmcArticleBody(doc, 'PMC12345'); } catch (e) { error = e.message; }
      return { name, expected, body, error, parserErrors: doc.getElementsByTagName('parsererror').length,
        qualified: doc.getElementsByTagName('article').length, local: doc.getElementsByTagNameNS('*', 'article').length };
    });
  }, source);
  console.log(JSON.stringify(results, null, 2));
  for (const result of results) {
    assert.equal(result.parserErrors, 0, result.name);
    if (result.expected) assert.equal(result.body, 'Study 12345', result.name);
    else {
      assert.equal(result.body, null, result.name);
      assert.match(result.error, /identity/, result.name);
    }
  }
} finally {
  await browser.close();
}

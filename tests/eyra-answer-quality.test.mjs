import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { buildEyraCommandPrompt } from '../src/lib/eyra-command-evidence.mjs';
import { fundingDeadlineLabel } from '../src/lib/funding-deadline.mjs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the interface language is a fallback, not an order that overrides a Greek question', () => {
  const prompt = buildEyraCommandPrompt({
    baseSystem: 'Base.', modePrompt: 'Mode.', language: 'English', style: 'Balanced.',
    query: 'pedestrian trajectory', evidenceBlocks: [], history: '',
    userRequest: 'Ποια είναι τα ερευνητικά κενά;',
  });
  assert.doesNotMatch(prompt, /Respond in English/);
  assert.match(prompt, /in the language of the latest user request/);
  assert.match(prompt, /Use English only when that request does not show a language/);
});

test('EYRA tables render as tables in the conversation', () => {
  const html = renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm] }, '| Κενό | Πηγή |\n|---|---|\n| Μεταφορά | P1 |'));
  assert.match(html, /<table>[\s\S]*<td>Μεταφορά<\/td>/);
  assert.match(read('src/components/eyra/EyraConversationTimeline.jsx'), /<ReactMarkdown remarkPlugins=\{\[remarkGfm\]\}[^\n]*linkEyraCitations\(msg\.content, msg\.sources\)/);
});

test('EU timestamps are shown as dates and other deadlines are unchanged', () => {
  assert.equal(fundingDeadlineLabel('2027-01-28T00:00:00.000+0000'), '2027-01-28');
  assert.equal(fundingDeadlineLabel('02/10/2027'), '02/10/2027');
  assert.equal(fundingDeadlineLabel(null), '');
});

test('an amount of "none" from Grants.gov is never shown as money', async t => {
  const { default: handler } = await import('../api/opportunities.js');
  const previousFetch = globalThis.fetch;
  const names = ['VITE_SUPABASE_ANON_KEY', 'VITE_SUPABASE_URL'];
  const previous = names.map(name => process.env[name]);
  process.env.VITE_SUPABASE_ANON_KEY = 'sb_publishable_disposable_test';
  process.env.VITE_SUPABASE_URL = 'https://eylo-test.supabase.co';
  t.after(() => {
    globalThis.fetch = previousFetch;
    names.forEach((name, index) => {
      if (previous[index] === undefined) delete process.env[name];
      else process.env[name] = previous[index];
    });
  });
  const amounts = {
    1: { awardFloor: '550', awardCeiling: 'none' },
    2: { awardFloor: 'none', awardCeiling: '250,000' },
    3: { awardFloor: 'none', awardCeiling: 'none' },
  };
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return Response.json({ id: 'user' });
    if (address.endsWith('/search2')) {
      return Response.json({ errorcode: 0, data: { hitCount: 3, oppHits: [1, 2, 3].map(id => ({ id: String(id), number: `N-${id}`, title: `Call ${id}`, oppStatus: 'posted' })) } });
    }
    if (address.includes('api.grants.gov')) {
      return Response.json({ data: { synopsis: amounts[JSON.parse(options.body).opportunityId] } });
    }
    throw new Error('EU portal is not part of this test.');
  };
  const response = {
    setHeader() {}, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; },
  };
  await handler({ method: 'GET', headers: { authorization: 'Bearer test' }, query: { q: 'ai' } }, response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.items.map(item => item.amount), ['From $550', 'Up to $250,000', '']);
});

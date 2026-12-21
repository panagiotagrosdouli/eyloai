import test from 'node:test';
import assert from 'node:assert/strict';
import { loginOnPreview, closePreviewBrowser } from '../scripts/preview-login.mjs';

const origin = 'https://preview.example.org';
const account = { email: 'fixture@example.test', password: 'private-marker' };

test('preview credentials stay on the approved login form through navigation and field changes', async () => {
  for (const mode of ['ok', 'redirect', 'changed', 'failure', 'wrong-path']) {
    const events = [];
    let current;
    const page = {
      async goto(url) {
        current = mode === 'wrong-path' ? origin + '/other' : url;
        return { ok: () => true, request: () => ({ redirectedFrom: () => mode === 'redirect' }) };
      },
      url: () => current,
      getByLabel: label => ({ fill: async value => {
        events.push(label);
        if (mode === 'changed') current = 'https://other.example.org/login';
        if (mode === 'failure' && label === 'Password') throw new Error(value);
      } }),
      getByRole: () => ({ click: async () => events.push('submit') }),
    };
    const run = loginOnPreview(page, origin, '/meetings', account);
    if (mode === 'ok') {
      await run;
      assert.deepEqual(events, ['Email address', 'Password', 'submit']);
    } else {
      await assert.rejects(run, e => /Preview sign-in failed/.test(e.message) && !e.message.includes(account.password));
      assert.deepEqual(events, mode === 'changed' ? ['Email address'] : mode === 'failure' ? ['Email address', 'Password'] : []);
    }
  }
});

test('preview browser close still runs after context cleanup failure and the suite cannot report success', async () => {
  let closed = false;
  await assert.rejects(closePreviewBrowser(
    { close: async () => { throw Error('private-marker'); } },
    { close: async () => { closed = true; } },
  ), /Preview browser cleanup failed/);
  assert.equal(closed, true);
});

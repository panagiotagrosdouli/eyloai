import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { submitContactInquiry } from '../src/lib/contact-submission.mjs';

const form = { name: 'Synthetic visitor', email: 'visitor@example.test', interest: 'Other', message: 'A synthetic research collaboration enquiry.', website: '' };
const url = '/api/contact';
const reply = (status, data) => ({ status, ok: status >= 200 && status < 300, json: async () => data });

test('contact only confirms the exact provider-acceptance receipt', async () => {
  let calls = 0;
  const result = await submitContactInquiry(url, form, async (path, options) => {
    calls++;
    assert.equal(path, url);
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), form);
    assert.equal(options.signal.aborted, false);
    return reply(200, { ok: true, delivery_status: 'accepted_by_provider' });
  });
  assert.equal(calls, 1);
  assert.deepEqual(result, { delivery_status: 'accepted_by_provider' });
});

test('bare success, malformed receipts, provider errors and network loss remain uncertain', async () => {
  for (const fetcher of [
    async () => reply(200, { ok: true }),
    async () => reply(200, { ok: 'true', delivery_status: 'accepted_by_provider' }),
    async () => reply(200, { ok: true, delivery_status: 'delivered' }),
    async () => reply(502, { error: 'provider error' }),
    async () => reply(503, { error: 'gateway unavailable' }),
    async () => ({ status: 200, ok: true, json: async () => { throw new Error('bad json'); } }),
    async () => { throw new Error('network error with sensitive detail'); },
  ]) {
    let calls = 0;
    await assert.rejects(submitContactInquiry(url, form, async (...args) => {
      calls++;
      return fetcher(...args);
    }), /could not be confirmed.*avoid immediately resending/i);
    assert.equal(calls, 1, 'never automatically resend an uncertain message');
  }
});

test('explicit disabled-service and validation responses do not report acceptance', async () => {
  await assert.rejects(submitContactInquiry(url, form, async () => reply(503, { error: 'The contact form is currently unavailable. Please try again later.' })), /has not been sent/);
  await assert.rejects(submitContactInquiry(url, form, async () => reply(400, { error: 'Please complete all fields with valid information.' })), /check your information/);
  await assert.rejects(submitContactInquiry(url, form, async () => reply(403, { error: 'Invalid request origin.' })), /request was rejected/i);
  await assert.rejects(submitContactInquiry(url, form, async () => reply(429, { error: 'Contact request limit reached. Please try again later.' })), /contact request limit.*has not been sent/i);
  await assert.rejects(submitContactInquiry(url, form, async () => reply(429, { error: 'gateway error' })), /could not be confirmed/i);
});

test('contact times out and aborts even when fetch never settles', async () => {
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  let signal;
  try {
    globalThis.setTimeout = callback => { queueMicrotask(callback); return 1; };
    globalThis.clearTimeout = () => {};
    await assert.rejects(submitContactInquiry(url, form, (_, options) => {
      signal = options.signal;
      return new Promise(() => {});
    }), /could not be confirmed/);
    assert.equal(signal.aborted, true);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
});

test('contact locks synchronously, preserves the draft on failure, and releases the lock', () => {
  const source = readFileSync(new URL('../src/pages/Contact.jsx', import.meta.url), 'utf8');
  assert.match(source, /submissionLock\.current \|\| careerStatus\.submitting/);
  assert.match(source, /submissionLock\.current = true;[\s\S]*await submitContactInquiry/);
  assert.match(source, /finally \{\s*submissionLock\.current = false/);
  assert.match(source, /aria-busy=\{careerStatus\.submitting\}/);
  assert.equal((source.match(/disabled=\{careerStatus\.submitting\}/g) || []).length, 5);
  const failure = source.slice(source.indexOf('} catch (error) {'), source.indexOf('} finally {', source.indexOf('} catch (error) {')));
  // The submit handler's catch must not clear the user's message.
  assert.doesNotMatch(failure, /setCareerForm/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eyraProviderRecoveryNotice } from '../src/lib/eyra-provider-recovery.mjs';

test('EYRA quota failures direct people to independent research without leaking provider details', () => {
  const notice = eyraProviderRecoveryNotice({ code: 'OPENAI_QUOTA_EXHAUSTED', status: 503, message: 'secret password' });
  assert.equal(notice.title, 'EYRA AI credits are unavailable');
  assert.match(notice.message, /administrator.*billing/);
  assert.doesNotMatch(notice.message, /secret|password/);
});

test('rate limits honor bounded retry hints and require an explicit next action', () => {
  const limited = eyraProviderRecoveryNotice({ code: 'OPENAI_RATE_LIMITED', status: 503, retryAfterSeconds: 14 });
  assert.match(limited.message, /14 seconds/);
  assert.match(eyraProviderRecoveryNotice({ status: 429 }).message, /cause is unknown/);
  assert.doesNotMatch(eyraProviderRecoveryNotice({ status: 429, message: 'key_123' }).message, /key_123/);
  assert.equal(eyraProviderRecoveryNotice({ code: 'EYRA_UNSUPPORTED_CITATION' }), null);
  assert.equal(eyraProviderRecoveryNotice({ code: 'PLAN_LIMIT_REACHED', status: 429 }).title, 'EYRA plan limit reached');
  assert.match(eyraProviderRecoveryNotice({ code: 'OPENAI_NOT_CONFIGURED' }).message, /administrator/);
  const unclassified = eyraProviderRecoveryNotice({ status: 429, retryAfterSeconds: 14, message: 'secret key_123' });
  assert.match(unclassified.message, /cause is unknown/);
  assert.doesNotMatch(unclassified.message, /14 seconds|temporarily rate-limited/);
  assert.doesNotMatch(unclassified.message, /secret|key_123/);
});

test('EYRA provider recovery is account-scoped, accessible and never silently resends a paid request', () => {
  const ui = readFileSync(new URL('../src/components/eyra/EyraCommandCenter.jsx', import.meta.url), 'utf8');
  assert.match(ui, /const \[providerNotice, setProviderNotice\] = useState\(null\)/);
  assert.match(ui, /setUserName\(''\); setActionError\(''\); setProviderNotice\(null\)/);
  assert.match(ui, /setProviderNotice\(eyraProviderRecoveryNotice\(error\)\)/);
  assert.match(ui, /role="status" aria-label="EYRA provider recovery"/);
  assert.match(ui, /setInput\(''\);\s+setProviderNotice\(null\);\s+setActionError\(''\);/);
  assert.match(ui, /to="\/search" onClick=\{onClose\}/);
  assert.match(ui, /Browse publications without AI/);
  assert.match(ui, /if \(controller\.signal\.aborted\) return/);
  assert.doesNotMatch(ui, /setTimeout\(\(\) => sendMessage/);
});

test('known tool failure codes take precedence over generic status and prevent blind writes', () => {
  for (const code of ['TOOL_FOLLOWUP_RATE_LIMITED', 'TOOL_FOLLOWUP_QUOTA_EXHAUSTED',
    'TOOL_FOLLOWUP_LIMIT_UNCLASSIFIED', 'TOOL_FOLLOWUP_FAILED', 'TOOL_BUDGET_EXCEEDED', 'INVALID_TOOL_SEQUENCE']) {
    for (const status of [401, 429, 503]) {
      const notice = eyraProviderRecoveryNotice({ code, status, message: 'private-marker', retryAfterSeconds: 12 });
      assert.equal(notice.title, 'Check workspace actions before retrying');
      assert.match(notice.message, /Inspect/);
      assert.doesNotMatch(notice.message, /private-marker|Sign in again|temporarily rate-limited/);
    }
  }
});
test('unclassified provider limits and upstream authentication failures retain distinct guidance', () => {
  const unclassified = eyraProviderRecoveryNotice({ code: 'OPENAI_LIMIT_UNCLASSIFIED', status: 429 });
  assert.equal(unclassified.title, 'EYRA limit could not be classified');
  assert.match(unclassified.message, /could not classify/);
  assert.equal(eyraProviderRecoveryNotice({ code: 'OPENAI_AUTH_FAILED', status: 401 }).title, 'EYRA provider needs attention');
  assert.equal(eyraProviderRecoveryNotice({ code: 'AI_GATEWAY_AUTH_FAILED', status: 403 }).title, 'EYRA provider needs attention');
  assert.match(eyraProviderRecoveryNotice({ code: 'AI_GATEWAY_AUTH_FAILED', status: 403 }).message, /Gateway.*credits/);
  assert.equal(eyraProviderRecoveryNotice({ code: 'SESSION_CHANGED', status: 429 }), null);
});

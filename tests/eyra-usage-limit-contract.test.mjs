import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FREE_MONTHLY_AI_ACTIONS, MONTHLY_AI_ACTIONS, freePoolActions, usageLimitMessage } from '../src/lib/eyra-usage-policy.mjs';

test('free and early-access monthly AI quota is shared by browser and server', () => {
  assert.equal(FREE_MONTHLY_AI_ACTIONS, 50);
  const api = readFileSync(new URL('../server/eyra-usage-boundary.mjs', import.meta.url), 'utf8');
  const billing = readFileSync(new URL('../src/lib/billing.js', import.meta.url), 'utf8');
  assert.match(api, /MONTHLY_AI_ACTIONS\[plan\]/);
  assert.match(billing, /ai_actions: FREE_MONTHLY_AI_ACTIONS/);
});

test('no plan has unlimited AI, and every sold plan shows its limit', async () => {
  for (const limit of Object.values(MONTHLY_AI_ACTIONS)) assert.ok(Number.isSafeInteger(limit) && limit > 0);
  const { PLAN_CATALOG } = await import('../src/lib/plan-catalog.js');
  assert.deepEqual(PLAN_CATALOG.map(plan => plan.key), ['free', 'student', 'pro']);
  for (const plan of PLAN_CATALOG) {
    assert.ok(plan.features.some(line => line === `${MONTHLY_AI_ACTIONS[plan.key]} EYRA answers a month`), plan.key);
  }
  const billingApi = readFileSync(new URL('../api/billing.js', import.meta.url), 'utf8');
  assert.doesNotMatch(billingApi, /monthly_ai_actions: (?:null|\d)/);
});

test('the free pool accepts zero and ignores malformed values', () => {
  assert.equal(freePoolActions({ EYRA_FREE_POOL_ACTIONS: '0' }), 0);
  assert.equal(freePoolActions({ EYRA_FREE_POOL_ACTIONS: '750' }), 750);
  for (const bad of [undefined, '', '-1', '1e9', 'unlimited']) assert.equal(freePoolActions({ EYRA_FREE_POOL_ACTIONS: bad }), 2000);
});

test('a paying user is never told they are on the free plan', () => {
  assert.doesNotMatch(usageLimitMessage({ plan: 'pro', limit: 400, billing: true }), /free plan|Upgrade/);
  assert.match(usageLimitMessage({ plan: 'free', limit: 50, billing: true }), /Upgrade/);
  assert.match(usageLimitMessage({ plan: 'free', limit: 50, poolExhausted: true }), /everyone/);
});

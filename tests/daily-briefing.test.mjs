import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDeterministicBriefing, dailyBriefingEnabled, generateDailyBriefing, runDailyBriefings } from '../server/daily-briefing.mjs';

test('daily briefing is opt-in and profiles without the flag are skipped', () => {
  assert.equal(dailyBriefingEnabled({ data: { daily_briefing_enabled: true } }), true);
  assert.equal(dailyBriefingEnabled({ data: {} }), false);
  assert.equal(dailyBriefingEnabled({ data: { daily_briefing_enabled: 'true' } }), false);
});

test('deterministic briefing uses only supplied workspace counts', () => {
  const result = buildDeterministicBriefing({
    profile: { data: { full_name: 'Researcher' } },
    projects: [{ data: { status: 'active' } }, { data: { status: 'completed' } }],
    discoveries: [{ data: { title: 'Paper' } }],
    notifications: [{ data: { read: false } }],
  });
  assert.match(result.summary, /1 active project/);
  assert.match(result.summary, /1 recent research discovery/);
  assert.match(result.summary, /1 unread notification/);
});

test('daily briefing falls back without inventing provider records', async () => {
  const result = await generateDailyBriefing({
    profile: { data: { full_name: 'Researcher' } },
    projects: [],
    discoveries: [],
    notifications: [],
  }, { fetcher: async () => { throw new Error('unavailable'); } });
  assert.equal(result.confidence, 'LOW');
  assert.match(result.summary, /0 active projects/);
});

test('a hung AI provider is bounded and does not block the records-only fallback', async () => {
  const result = await generateDailyBriefing({
    profile: { data: { full_name: 'Researcher' } },
  }, { fetcher: async () => new Promise(() => {}), timeoutMs: 20 });
  assert.equal(result.confidence, 'LOW');
});

test('daily briefing uses the configured AI Gateway instead of requiring OpenAI', async () => {
  const previousProvider = process.env.EYRA_AI_PROVIDER;
  const previousGatewayKey = process.env.AI_GATEWAY_API_KEY;
  const previousOpenAiKey = process.env.OPENAI_API_KEY;
  process.env.EYRA_AI_PROVIDER = 'gateway';
  process.env.AI_GATEWAY_API_KEY = 'gateway-test-key';
  delete process.env.OPENAI_API_KEY;
  try {
    let request;
    const result = await generateDailyBriefing({ profile: { data: { full_name: 'Researcher' } } }, {
      fetcher: async (url, options) => {
        request = { url, options };
        return { ok: true, json: async () => ({ output_text: JSON.stringify({ title: 'Gateway briefing', summary: 'Supplied records only.', confidence: 'HIGH' }) }) };
      },
    });
    assert.equal(request.url, 'https://ai-gateway.vercel.sh/v1/responses');
    assert.match(request.options.headers.authorization, /^Bearer gateway-test-key$/);
    assert.equal(result.title, 'Gateway briefing');
  } finally {
    if (previousProvider === undefined) delete process.env.EYRA_AI_PROVIDER;
    else process.env.EYRA_AI_PROVIDER = previousProvider;
    if (previousGatewayKey === undefined) delete process.env.AI_GATEWAY_API_KEY;
    else process.env.AI_GATEWAY_API_KEY = previousGatewayKey;
    if (previousOpenAiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousOpenAiKey;
  }
});

test('daily briefing creates one idempotent notification per enabled owner', async () => {
  const calls = [];
  const supabase = async (path, options = {}) => {
    calls.push({ path, options });
    if (path.startsWith('profiles?')) return [{ user_id: '123e4567-e89b-12d3-a456-426614174000', data: { daily_briefing_enabled: true, full_name: 'Researcher' } }];
    if (path.startsWith('notifications?')) return [];
    if (path.startsWith('projects?') || path.startsWith('monitoring_discoveries?')) return [];
    if (path === 'notifications') return null;
    throw new Error('unexpected query');
  };
  const result = await runDailyBriefings({ supabase, now: new Date('2026-12-27T08:00:00.000Z') });
  assert.equal(result.checked, 1);
  assert.equal(result.created, 1);
  assert.equal(calls.filter(call => call.path === 'notifications').length, 1);
});

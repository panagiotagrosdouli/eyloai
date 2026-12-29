import test from 'node:test';
import assert from 'node:assert/strict';
import { runResearchPipeline } from '../server/research/pipeline.mjs';

function setEnv(t, values) {
  for (const [key, value] of Object.entries(values)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
}
const env = { SUPABASE_URL: 'https://fixtureprojectrefabc.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

function fixtureFetch(log) {
  return async (url) => {
    const target = String(url);
    log.push(target);
    if (target.includes('/auth/v1/user')) return json({ id: '11111111-1111-4111-8111-111111111111' });
    if (target.includes('/rest/v1/research_runs')) return json([]);
    throw new Error('provider called');
  };
}

test('an exhausted plan stops before any scholarly or AI provider call', async (t) => {
  setEnv(t, env);
  const log = [];
  await assert.rejects(runResearchPipeline({
    query: 'coastal adaptation', authorization: 'Bearer token', fetcher: fixtureFetch(log),
    reserveAction: async () => { throw Object.assign(new Error('limit'), { code: 'PLAN_LIMIT_REACHED', status: 429 }); },
  }), { code: 'PLAN_LIMIT_REACHED', status: 429 });
  assert.equal(log.every((url) => url.includes('supabase.co')), true, log.join());
});

test('the default gate fails closed when a metered provider has no usage controls', async (t) => {
  setEnv(t, { ...env, EYRA_AI_PROVIDER: 'openai', OPENAI_API_KEY: 'sk-fixture', SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '' });
  const realFetch = globalThis.fetch;
  const log = [];
  globalThis.fetch = fixtureFetch(log);
  t.after(() => { globalThis.fetch = realFetch; });
  await assert.rejects(runResearchPipeline({ query: 'coastal adaptation', authorization: 'Bearer token', fetcher: globalThis.fetch }),
    { code: 'USAGE_CONTROLS_UNAVAILABLE', status: 503 });
  assert.equal(log.some((url) => url.includes('api.openai.com')), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { probeReleaseTarget, probeScholarlyProviders } from '../src/lib/deployment-probe.mjs';
const commit = 'a'.repeat(40);
const flags = { ai: true, contact: true, billing: true, scheduled_monitoring: false, institution_analytics: false };
function fetcher(overrides = {}) {
  return async (url, options) => {
    assert.equal(options.method, undefined, 'probe only performs public GET requests');
    assert.equal(options.headers.authorization, undefined);
    if (overrides[url.pathname]) return overrides[url.pathname]();
    if (url.pathname === '/api/discovery') {
      assert.equal(url.searchParams.get('provider'), 'openalex_works');
      assert.equal(url.searchParams.get('limit'), '1');
      return Response.json({ results: [{ id: 'https://openalex.org/W123', title: 'Climate adaptation' }] });
    }
    return Response.json(url.pathname === '/release.json' ? { git_commit: commit } : url.pathname === '/api/deployment-status' ? { deployment_sha: commit, provenance_verified: true, environment: 'preview' } : flags);
  };
}
test('matching public provenance only passes a read-only probe, never market readiness or production authorization', async () => {
  const result = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit, fetcher: fetcher() });
  assert.equal(result.decision, 'PROBE_PASSED');
  assert.equal(result.market_readiness_proven, false);
  assert.equal(result.production_authorized, false);
});

test('green provenance and capability flags cannot hide a discovery quota outage', async () => {
  const result = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit,
    fetcher: fetcher({ '/api/discovery': () => Response.json({ code: 'DISCOVERY_RATE_LIMIT_UNAVAILABLE', error: 'never reflect internal provider detail' }, { status: 503 }) }) });
  assert.equal(result.identity_verified, true);
  assert.equal(result.discovery_available, false);
  assert.equal(result.decision, 'PROBE_FAILED');
  assert.ok(result.issues.some(issue => issue.includes('DISCOVERY_RATE_LIMIT_UNAVAILABLE')));
  assert.ok(!JSON.stringify(result).includes('never reflect'));
});

test('public smoke identifies a safe scholarly provider rate-limit code without retaining its body', async () => {
  const result = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit,
    fetcher: fetcher({ '/api/discovery': () => Response.json({ code: 'SOURCE_RATE_LIMITED', error: 'private provider detail' }, { status: 429 }) }) });
  const discovery = result.endpoints.find(endpoint => endpoint.path.startsWith('/api/discovery'));
  assert.equal(discovery.status, 429);
  assert.match(discovery.error, /SOURCE_RATE_LIMITED/);
  assert.doesNotMatch(JSON.stringify(result), /private provider detail/);
});

test('discovery HTTP200 error, empty results and SPA fallback cannot satisfy smoke retrieval', async () => {
  for (const response of [Response.json({ error: 'unavailable' }), Response.json({ results: [] }), new Response('<html>fallback</html>')]) {
    const result = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit,
      fetcher: fetcher({ '/api/discovery': () => response }) });
    assert.equal(result.discovery_available, false);
    assert.equal(result.decision, 'PROBE_FAILED');
  }
});
test('HTTP200 HTML SPA fallback is an API failure, not evidence of a working backend', async () => {
  const result = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit,
    fetcher: fetcher({ '/api/deployment-status': () => new Response('<html>SPA fallback</html>', { headers: { 'content-type': 'text/html' } }) }) });
  assert.equal(result.decision, 'PROBE_FAILED');
  assert.ok(result.issues.some(issue => issue.includes('Expected JSON')));
  assert.equal(result.identity_verified, false);
  assert.equal(result.endpoints.find(endpoint => endpoint.path === '/api/deployment-status').status, 200);
});
test('an old manifest and disabled billing cannot be promoted to source/provider acceptance', async () => {
  const result = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit,
    fetcher: fetcher({ '/release.json': () => Response.json({ release: 'old label only' }), '/api/capabilities': () => Response.json({ ...flags, billing: false }) }) });
  assert.equal(result.decision, 'PROBE_FAILED');
  assert.equal(result.observed_manifest_sha, null);
  assert.equal(result.configured_capabilities, null);
  assert.equal(result.discovery_available, null);
  assert.equal(result.smoke_attempted, false);
});
test('public probes reject embedded credentials and cap JSON responses instead of logging untrusted bodies', async () => {
  await assert.rejects(probeReleaseTarget({ baseUrl: 'https://user:password@preview.example.org', expectedCommit: commit, fetcher: fetcher() }), /without credentials/);
  const result = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit,
    fetcher: fetcher({ '/release.json': () => Response.json({ raw: 'x'.repeat(70000) }) }) });
  assert.equal(result.decision, 'PROBE_FAILED');
  assert.ok(result.issues.some(issue => issue.includes('budget')));
  assert.ok(JSON.stringify(result).length < 5000, 'raw response bodies are not retained in the report');
});

test('identity-only probe never uses provider quota or treats skipped checks as successful', async () => {
  const calls = [];
  const fixture = fetcher();
  const result = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit, mode: 'identity-only',
    fetcher: (url, options) => {
      calls.push(url.pathname);
      assert.equal(options.redirect, 'error');
      return fixture(url, options);
    },
  });
  assert.deepEqual(calls, ['/release.json', '/api/deployment-status']);
  assert.equal(result.probe_mode, 'identity-only');
  assert.equal(result.identity_verified, true);
  assert.equal(result.decision, 'PROBE_PASSED');
  assert.equal(result.discovery_available, null);
  assert.equal(result.configured_capabilities, null);
  assert.equal(result.market_readiness_proven, false);
  assert.equal(result.production_authorized, false);
});

test('identity-only reports an older deployed SHA without disclosing transport errors', async () => {
  const older = 'b'.repeat(40);
  const old = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit, mode: 'identity-only',
    fetcher: fetcher({
      '/release.json': () => Response.json({ git_commit: older }),
      '/api/deployment-status': () => Response.json({ deployment_sha: older, provenance_verified: true }),
    }),
  });
  assert.equal(old.decision, 'PROBE_FAILED');
  assert.equal(old.observed_manifest_sha, older);
  assert.equal(old.observed_deployment_sha, older);
  const unavailable = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit, mode: 'identity-only',
    fetcher: fetcher({ '/api/deployment-status': () => { throw new Error('transport-private-marker'); } }),
  });
  assert.equal(unavailable.decision, 'PROBE_FAILED');
  assert.doesNotMatch(JSON.stringify(unavailable), /transport-private-marker/);
});

test('free beta smoke can omit billing but still checks other capabilities and discovery', async () => {
  const noBilling = fetcher({ '/api/capabilities': () => Response.json({ ...flags, billing: false }) });
  const result = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit, fetcher: noBilling, billingRequired: false });
  assert.equal(result.decision, 'PROBE_PASSED');
  assert.equal(result.configured_capabilities.billing, false);
  assert.equal(result.discovery_available, true);
  assert.deepEqual(result.required_capabilities, ['ai', 'contact']);
  assert.deepEqual(result.excluded_capabilities, ['billing']);
  const defaultCheck = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit, fetcher: noBilling });
  assert.equal(defaultCheck.decision, 'PROBE_FAILED');
  const noContact = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit, billingRequired: false,
    fetcher: fetcher({ '/api/capabilities': () => Response.json({ ...flags, billing: false, contact: false }) }),
  });
  assert.equal(noContact.decision, 'PROBE_FAILED');
  assert.ok(noContact.issues.some(issue => issue.includes('contact')));
});

test('all-source diagnostic distinguishes provider records from rate limits and HTTP 200 error bodies', async () => {
  const calls = [];
  const fallback = fetcher();
  const result = await probeScholarlyProviders({ baseUrl: 'https://preview.example.org', expectedCommit: commit,
    fetcher: async (url, options) => {
      if (url.pathname !== '/api/discovery') return fallback(url, options);
      const provider = url.searchParams.get('provider'); calls.push(provider);
      assert.equal(url.searchParams.get('limit'), '1');
      assert.equal(options.redirect, 'error');
      assert.equal(options.method, undefined);
      if (provider === 'crossref') return Response.json({ message: { items: [{ DOI: '10.1234/fixture', title: ['Fixture paper'] }] } });
      if (provider === 'europe_pmc') return Response.json({ resultList: { result: [{ id: '123', title: 'Fixture paper' }] } });
      if (provider === 'arxiv') return new Response('<feed><entry><id>https://arxiv.org/abs/1234</id><title>Fixture</title></entry></feed>', { headers: { 'content-type': 'application/atom+xml' } });
      if (provider === 'semantic_scholar') return Response.json({ code: 'SOURCE_RATE_LIMITED', error: 'private-marker' }, { status: 429 });
      return Response.json({ error: 'unavailable' });
    } });
  assert.equal(new Set(calls).size, 5);
  assert.equal(calls.length, 5);
  assert.equal(result.identity_verified, true);
  assert.deepEqual(result.providers.map(row => row.outcome), ['no_verified_record', 'record_returned', 'record_returned', 'record_returned', 'unavailable']);
  assert.equal(result.providers[4].code, 'SOURCE_RATE_LIMITED');
  assert.equal(result.decision, 'PROBE_FAILED');
  assert.equal(result.production_authorized, false);
  assert.doesNotMatch(JSON.stringify(result), /private-marker/);
});

test('all-source diagnostic skips all providers on wrong deployment SHA', async () => {
  const calls = [];
  const result = await probeScholarlyProviders({ baseUrl: 'https://preview.example.org', expectedCommit: commit,
    fetcher: async url => { calls.push(url.pathname); return Response.json({ git_commit: 'b'.repeat(40) }); } });
  assert.deepEqual(calls, ['/release.json', '/api/deployment-status']);
  assert.equal(result.providers.length, 5);
  assert.ok(result.providers.every(row => row.outcome === 'not_tested'));
  assert.equal(result.decision, 'PROBE_FAILED');
});

test('all-source diagnostic cannot pass if the deployment changes during the sample', async () => {
  let manifestReads = 0;
  const result = await probeScholarlyProviders({ baseUrl: 'https://preview.example.org', expectedCommit: commit,
    fetcher: async url => {
      if (url.pathname === '/release.json') return Response.json({ git_commit: ++manifestReads === 1 ? commit : 'b'.repeat(40) });
      if (url.pathname === '/api/deployment-status') return Response.json({ deployment_sha: commit, provenance_verified: true });
      switch (url.searchParams.get('provider')) {
        case 'openalex_works': return Response.json({ results: [{ id: 'W1', title: 'Paper' }] });
        case 'crossref': return Response.json({ message: { items: [{ DOI: '10.1234/fixture', title: ['Paper'] }] } });
        case 'europe_pmc': return Response.json({ resultList: { result: [{ id: '123', title: 'Paper' }] } });
        case 'arxiv': return new Response('<feed><entry><id>1</id><title>Paper</title></entry></feed>', { headers: { 'content-type': 'application/atom+xml' } });
        default: return Response.json({ data: [{ paperId: '1', title: 'Paper' }] });
      }
    } });
  assert.ok(result.providers.every(row => row.outcome === 'record_returned'));
  assert.equal(result.identity_verified, false);
  assert.equal(result.decision, 'PROBE_FAILED');
});

test('coordination failures keep their safe code in a public release probe', async () => {
  for (const code of ['PROVIDER_COORDINATION_UNAVAILABLE', 'SOURCE_COORDINATION_DEFERRED']) {
    const result = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit,
      fetcher: fetcher({ '/api/discovery': () => Response.json({ code, error: 'private-detail' }, { status: 503 }) }) });
    assert.ok(result.issues.some(issue => issue.includes(code)));
    assert.doesNotMatch(JSON.stringify(result), /private-detail/);
  }
});

test('public probe distinguishes shared coordination, internal deferral and invalid upstream envelope without raw messages', async () => {
  for (const [code,status] of [['PROVIDER_COORDINATION_UNAVAILABLE',503], ['SOURCE_COORDINATION_DEFERRED',429], ['INVALID_SOURCE_RESPONSE',502], ['UNRECOGNIZED_PRIVATE_CODE',503]]) {
    const result = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit,
      fetcher: fetcher({ '/api/discovery': () => Response.json({ code, error: 'private-marker' }, { status }) }) });
    assert.equal(result.decision, 'PROBE_FAILED');
    assert.equal(result.discovery_available, false);
    const serialized = JSON.stringify(result);
    assert.equal(serialized.includes(code), code !== 'UNRECOGNIZED_PRIVATE_CODE');
    assert.doesNotMatch(serialized, /private-marker/);
  }
});

test('wrong initial SHA skips capability and discovery requests entirely', async () => {
  const calls = [];
  const fixture = fetcher({ '/release.json': () => Response.json({ git_commit: 'b'.repeat(40) }) });
  const result = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit,
    fetcher: (url, options) => { calls.push(url.pathname); return fixture(url, options); } });
  assert.deepEqual(calls, ['/release.json', '/api/deployment-status']);
  assert.equal(result.smoke_attempted, false);
  assert.equal(result.configured_capabilities, null);
  assert.equal(result.discovery_available, null);
  assert.equal(result.decision, 'PROBE_FAILED');
});

test('smoke cannot pass if deployment identity changes after the sample', async () => {
  let manifestReads = 0;
  const calls = [];
  const fixture = fetcher({ '/release.json': () => Response.json({ git_commit: ++manifestReads === 1 ? commit : 'b'.repeat(40) }) });
  const result = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit,
    fetcher: (url, options) => { calls.push(url.pathname); return fixture(url, options); } });
  assert.deepEqual(calls, ['/release.json', '/api/deployment-status', '/api/capabilities', '/api/discovery', '/release.json', '/api/deployment-status']);
  assert.equal(result.smoke_attempted, true);
  assert.equal(result.identity_verified, false);
  assert.equal(result.postflight_manifest_sha, 'b'.repeat(40));
  assert.equal(result.decision, 'PROBE_FAILED');
  assert.equal(result.production_authorized, false);
});

test('smoke cannot pass with unavailable postflight identity', async () => {
  let reads = 0;
  const result = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit,
    fetcher: fetcher({ '/api/deployment-status': () => ++reads === 1
      ? Response.json({ deployment_sha: commit, provenance_verified: true })
      : Response.json({ error: 'private-marker' }, { status: 503 }) }) });
  assert.equal(result.identity_verified, false);
  assert.equal(result.decision, 'PROBE_FAILED');
  assert.equal(result.endpoints.find(e => e.phase === 'postflight' && e.path === '/api/deployment-status').status, 503);
  assert.doesNotMatch(JSON.stringify(result), /private-marker/);
});

test('a whitespace-only record ID and non-string expected SHA cannot pass smoke', async () => {
  const result = await probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: commit,
    fetcher: fetcher({ '/api/discovery': () => Response.json({ results: [{ id: ' ', title: 'Paper' }] }) }) });
  assert.equal(result.decision, 'PROBE_FAILED');
  await assert.rejects(probeReleaseTarget({ baseUrl: 'https://preview.example.org', expectedCommit: [commit], fetcher: fetcher() }), /exact reviewed commit/);
});

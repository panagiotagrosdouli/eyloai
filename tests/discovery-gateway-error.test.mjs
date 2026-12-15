import test from "node:test";
import assert from "node:assert/strict";
import { discoveryGatewayError } from "../src/lib/discovery-gateway-error.mjs";
import { searchAllPapersWithStatus } from "../src/lib/eyra-api.js";
import { formatUnavailableSource } from "../src/lib/discovery-source-status.js";

test("gateway health codes are allowlisted and HTTP-bound without reflecting upstream messages", async () => {
  const error = await discoveryGatewayError(
    new Response(
      JSON.stringify({
        code: "DISCOVERY_RATE_LIMIT_UNAVAILABLE",
        error: "secret upstream details",
      }),
      { status: 503, headers: { "content-type": "application/json" } },
    ),
  );
  assert.equal(error.code, "DISCOVERY_RATE_LIMIT_UNAVAILABLE");
  assert.equal(error.status, 503);
  assert.equal(error.message.includes("secret"), false);
  const coordinatorError = await discoveryGatewayError(
    new Response(
      JSON.stringify({
        code: "PROVIDER_COORDINATION_UNAVAILABLE",
        error: "private database detail",
      }),
      { status: 503, headers: { "content-type": "application/json" } },
    ),
  );
  assert.equal(coordinatorError.code, "PROVIDER_COORDINATION_UNAVAILABLE");
  assert.equal(coordinatorError.status, 503);
  assert.equal(coordinatorError.message.includes("database"), false);
  const wrongStatus = await discoveryGatewayError(
    new Response('{"code":"DISCOVERY_RATE_LIMIT_UNAVAILABLE"}', {
      status: 401,
      headers: { "content-type": "application/json" },
    }),
  );
  assert.equal(wrongStatus.code, undefined);
  const unknown = await discoveryGatewayError(
    new Response('{"code":"DATABASE_SECRET_UNSET"}', {
      status: 503,
      headers: { "content-type": "application/json" },
    }),
  );
  assert.equal(unknown.code, undefined);
});

test("malformed and oversized gateway bodies preserve status but never produce trusted codes", async () => {
  for (const body of [
    "<html>503 error</html>",
    '{"code":"DISCOVERY_RATE_LIMIT_UNAVAILABLE"' + " ".repeat(9000),
  ]) {
    const error = await discoveryGatewayError(
      new Response(body, {
        status: 503,
        headers: { "content-type": "application/json" },
      }),
    );
    assert.equal(error.code, undefined);
    assert.equal(error.status, 503);
  }
});

test("search reports a failed EYLO gateway separately from provider health and never falls back directly", async () => {
  const previousFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url) => {
    requests.push(String(url));
    return new Response('{"code":"DISCOVERY_RATE_LIMIT_UNAVAILABLE"}', {
      status: 503,
      headers: { "content-type": "application/json" },
    });
  };
  try {
    const result = await searchAllPapersWithStatus("sleep learning", {
      proxyBaseUrl: "https://gateway.example",
    });
    assert.equal(requests.length, 5);
    assert.ok(
      requests.every((url) =>
        url.startsWith("https://gateway.example/api/discovery?"),
      ),
    );
    assert.equal(result.papers.length, 0);
    assert.equal(result.available_source_count, 0);
    assert.ok(
      result.source_status.every(
        (source) =>
          source.error_status === 503 &&
          source.error_code === "DISCOVERY_RATE_LIMIT_UNAVAILABLE",
      ),
    );
    assert.match(
      formatUnavailableSource(result.source_status[0]),
      /through EYLO’s research connection/,
    );
    assert.doesNotMatch(
      formatUnavailableSource(result.source_status[0]),
      /OpenAlex is temporarily unavailable/,
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("provider-coordination outage is retained as an EYLO gateway failure for all paper indexes", async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    JSON.stringify({ code: "PROVIDER_COORDINATION_UNAVAILABLE", error: "private database detail" }),
    { status: 503, headers: { "content-type": "application/json" } },
  );
  try {
    const result = await searchAllPapersWithStatus("sleep learning", { proxyBaseUrl: "https://gateway.example" });
    assert.equal(result.papers.length, 0);
    assert.equal(result.available_source_count, 0);
    assert.equal(result.unavailable_source_count, 5);
    assert.ok(result.source_status.every(source => source.error_code === "PROVIDER_COORDINATION_UNAVAILABLE" && source.error_status === 503));
    assert.match(formatUnavailableSource(result.source_status[0]), /through EYLO’s research connection/);
    assert.doesNotMatch(formatUnavailableSource(result.source_status[0]), /temporarily unavailable \(HTTP 503\)/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("the shared EYLO quota and provider-specific429 are described separately", async () => {
  const error = await discoveryGatewayError(
    new Response('{"code":"DISCOVERY_RATE_LIMITED"}', {
      status: 429,
      headers: { "content-type": "application/json" },
    }),
  );
  assert.equal(error.code, "DISCOVERY_RATE_LIMITED");
  assert.match(
    formatUnavailableSource({
      label: "arXiv",
      error_code: error.code,
      error_status: 429,
    }),
    /EYLO’s search limit/,
  );
  assert.equal(
    formatUnavailableSource({ label: "Semantic Scholar", error_status: 429 }),
    "Semantic Scholar is rate limited (HTTP 429)",
  );
});


test('temporary internal coordination is not misreported as external rate limiting', async () => {
  const error = await discoveryGatewayError(new Response(JSON.stringify({code: 'SOURCE_COORDINATION_DEFERRED', error: 'private detail'}), {status: 429, headers: {'content-type': 'application/json'}}));
  assert.equal(error.code, 'SOURCE_COORDINATION_DEFERRED');
  assert.match(formatUnavailableSource({label:'Semantic Scholar', error_code:error.code, error_status:error.status}), /deferred by EYLO/);
  assert.doesNotMatch(error.message, /private detail/);
});


test('provider-specific rate limits and invalid responses retain safe provenance end to end', async () => {
  const previousFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async url => {
    requests.push(String(url));
    const provider = new URL(String(url)).searchParams.get('provider');
    const rateLimited = provider === 'semantic_scholar';
    return new Response(JSON.stringify({ code: rateLimited ? 'SOURCE_RATE_LIMITED' : 'INVALID_SOURCE_RESPONSE', error: 'private upstream detail' }), {
      status: rateLimited ? 429 : 502, headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const result = await searchAllPapersWithStatus('sleep learning', { proxyBaseUrl: 'https://gateway.example' });
    assert.equal(requests.length, 5);
    assert.ok(requests.every(url => url.startsWith('https://gateway.example/api/discovery?')));
    assert.equal(result.available_source_count, 0);
    assert.equal(result.papers.length, 0);
    assert.ok(result.source_status.every(source => !('latency_ms' in source)));
    const semantic = result.source_status.find(source => source.id === 'semantic_scholar');
    assert.equal(semantic.error_status, 429);
    assert.equal(semantic.error_code, 'SOURCE_RATE_LIMITED');
    assert.match(formatUnavailableSource(semantic), /rate limited/);
    for (const source of result.source_status.filter(source => source.id !== 'semantic_scholar')) {
      assert.equal(source.error_status, 502);
      assert.equal(source.error_code, 'INVALID_SOURCE_RESPONSE');
      assert.match(formatUnavailableSource(source), /invalid scholarly response/);
    }
    assert.doesNotMatch(JSON.stringify(result), /private upstream detail/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('new source error codes are accepted only at their declared HTTP status', async () => {
  for (const [code, status] of [['SOURCE_RATE_LIMITED', 429], ['INVALID_SOURCE_RESPONSE', 502]]) {
    const response = actualStatus => new Response(JSON.stringify({ code, error: 'private detail' }), { status: actualStatus, headers: { 'content-type': 'application/json' } });
    const valid = await discoveryGatewayError(response(status));
    assert.equal(valid.code, code);
    assert.doesNotMatch(valid.message, /private detail/);
    assert.equal((await discoveryGatewayError(response(503))).code, undefined);
  }
});

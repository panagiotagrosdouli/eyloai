import test from 'node:test';
import assert from 'node:assert/strict';

import handler from '../server/euraxess.js';

function createResponse() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
}

const currentEuraxessMarkup = `
  <ul aria-label="Search results items">
    <li>
      <div id="job-teaser-content">
        <div class="label-thumbnail-wrapper">
          <ul>
            <li class="ecl-content-block__label-item"><span>JOB</span></li>
            <li class="ecl-content-block__label-item"><span>France</span></li>
          </ul>
        </div>
        <article>
          <ul>
            <li><a href="/partnering/organisations/profile/cnrs">CNRS</a></li>
            <li>Posted on: 7 November 2026</li>
          </ul>
          <h3><a href="/jobs/478694"><span>PhD position: Climate resilience</span></a></h3>
          <div class="ecl-content-block__description"><p>Research on climate adaptation.</p></div>
        </article>
      </div>
    </li>
  </ul>`;

test('EURAXESS parser accepts its current id-based result wrapper', async () => {
  const previousFetch = globalThis.fetch;
  let requestedUrl;
  globalThis.fetch = async url => {
    requestedUrl = new URL(url);
    return { ok: true, text: async () => currentEuraxessMarkup };
  };

  try {
    const response = createResponse();
    await handler({ method: 'GET', headers: {}, query: { q: 'climate' } }, response);

    assert.equal(requestedUrl.searchParams.get('f[0]'), 'keywords:climate');
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.items.length, 1);
    assert.equal(response.body.items[0].title, 'PhD position: Climate resilience');
    assert.equal(response.body.items[0].organization, 'CNRS');
    assert.equal(response.body.items[0].country, 'France');
    assert.equal(response.body.items[0].description, 'Research on climate adaptation.');
    assert.equal(response.body.items[0].source_url, 'https://euraxess.ec.europa.eu/jobs/478694');
    assert.equal(response.body.items[0].source, 'EURAXESS');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('EURAXESS parser still accepts the previous class-based result wrapper', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    text: async () => currentEuraxessMarkup.replace('id="job-teaser-content"', 'class="job-teaser-content"'),
  });

  try {
    const response = createResponse();
    await handler({ method: 'GET', headers: {}, query: { q: 'climate' } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.items.length, 1);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('EURAXESS rejects a successful HTML maintenance page instead of claiming zero jobs', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, text: async () => '<html><h1>Service temporarily unavailable</h1></html>' });
  try {
    const response = createResponse();
    await handler({ method: 'GET', headers: {}, query: { q: 'postdoc' } }, response);
    assert.equal(response.statusCode, 502);
    assert.match(response.body.error, /recogniz|unavailable/i);
  } finally { globalThis.fetch = previousFetch; }
});

test('EURAXESS accepts an explicit empty search and rejects off-domain posting links', async () => {
  const previousFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: true, text: async () => '<div class="view-empty">No results found</div>' });
    let response = createResponse();
    await handler({ method: 'GET', headers: {}, query: { q: 'postdoc' } }, response);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body.items, []);
    globalThis.fetch = async () => ({ ok: true, text: async () => currentEuraxessMarkup.replace('/jobs/478694', 'https://untrusted.example/jobs/478694') });
    response = createResponse();
    await handler({ method: 'GET', headers: {}, query: { q: 'postdoc' } }, response);
    assert.equal(response.statusCode, 502);
  } finally { globalThis.fetch = previousFetch; }
});

test('EURAXESS pagination follows the upstream next-page marker even with a short page', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, text: async () => currentEuraxessMarkup + '<a rel="next" href="?page=1">Next page</a>' });
  try {
    const response = createResponse();
    await handler({ method: 'GET', headers: {}, query: { q: 'climate' } }, response);
    assert.equal(response.body.items.length, 1);
    assert.equal(response.body.has_more, true);
  } finally { globalThis.fetch = previousFetch; }
});


test('EURAXESS can use its official national mirror after an upstream outage', async () => {
  const previousFetch = globalThis.fetch;
  const destinations = [];
  globalThis.fetch = async url => {
    destinations.push(new URL(url));
    if (destinations.length === 1) return { ok: false, status: 503 };
    return {
      ok: true,
      text: async () => currentEuraxessMarkup.replace('/jobs/478694', 'https://www.euraxess.se/jobs/478694'),
    };
  };
  try {
    const response = createResponse();
    await handler({ method: 'GET', headers: {}, query: { q: 'climate' } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.source_mirror, true);
    assert.equal(destinations.length, 2);
    assert.equal(destinations[1].hostname, 'www.euraxess.se');
    assert.equal(response.body.items[0].source_url, 'https://euraxess.ec.europa.eu/jobs/478694');
  } finally { globalThis.fetch = previousFetch; }
});

test('EURAXESS never invents a job when all official sources fail', async () => {
  const previousFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return { ok: false, status: 502 }; };
  try {
    const response = createResponse();
    await handler({ method: 'GET', headers: {}, query: { q: 'doctoral' } }, response);
    assert.equal(response.statusCode, 502);
    assert.equal(response.body.code, 'EURAXESS_UPSTREAM_UNAVAILABLE');
    assert.equal(calls, 4);
    assert.equal(response.body.items, undefined);
  } finally { globalThis.fetch = previousFetch; }
});


test('EURAXESS falls back beyond Sweden and tolerates invalid numeric entities', async () => {
  const previousFetch = globalThis.fetch;
  const hosts = [];
  globalThis.fetch = async url => {
    hosts.push(new URL(url).hostname);
    if (hosts.length < 3) return { ok: false, status: 503 };
    return { ok: true, text: async () => currentEuraxessMarkup.replace('Research on climate adaptation.', 'Research on climate &#99999999; adaptation.') };
  };
  try {
    const response = createResponse();
    await handler({ method: 'GET', headers: {}, query: { q: 'climate' } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(hosts[2], 'www.euraxess.es');
    assert.equal(response.body.source_mirror, true);
    assert.match(response.body.items[0].description, /adaptation/);
  } finally { globalThis.fetch = previousFetch; }
});

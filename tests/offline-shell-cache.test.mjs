import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const origin = 'https://eylo.test';
const source = readFileSync(new URL('../public/sw-offline.js', import.meta.url), 'utf8');

function createWorker() {
  const handlers = new Map();
  const stores = new Map();
  const keyOf = request => new URL(typeof request === 'string' ? request : request.url, origin).href;
  class MemoryCache {
    constructor() { this.values = new Map(); }
    async put(request, response) { this.values.set(keyOf(request), response.clone()); }
    async match(request) { return this.values.get(keyOf(request))?.clone(); }
  }
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new MemoryCache());
      return stores.get(name);
    },
    async delete(name) { return stores.delete(name); },
    async keys() { return [...stores.keys()]; },
    async match(request, { cacheName } = {}) {
      return cacheName ? stores.get(cacheName)?.match(request) : undefined;
    },
  };
  let shell = '<!doctype html><script src="/assets/app-a.js"></script>';
  let online = true;
  const failedAssets = new Set();
  const requested = [];
  let assetGate = null;
  const network = async request => {
    const url = new URL(typeof request === 'string' ? request : request.url, origin);
    requested.push(url.href);
    if (!online) throw new TypeError('network unavailable');
    if (url.pathname === '/') return new Response(shell, { headers: { 'content-type': 'text/html' } });
    if (failedAssets.has(url.pathname)) throw new TypeError('asset unavailable');
    if (url.pathname.endsWith('app-a.js') && assetGate) {
      assetGate.started();
      await assetGate.blocked;
    }
    return new Response(`asset:${url.pathname}`, { headers: { 'content-type': 'application/javascript' } });
  };
  const self = {
    location: { origin },
    clients: { claim: async () => {} },
    skipWaiting: async () => {},
    addEventListener(type, callback) { handlers.set(type, callback); },
  };
  vm.runInNewContext(source, { self, caches, fetch: network, URL, Response, Promise, Date, Math });

  async function prepare(urls = []) {
    let response;
    const waits = [];
    handlers.get('message')({
      data: { type: 'EYLO_CACHE_SHELL', urls },
      ports: [{ postMessage(value) { response = value; } }],
      waitUntil(promise) { waits.push(promise); },
    });
    await Promise.all(waits);
    return response;
  }

  async function fetchFallback(path, mode = 'no-cors') {
    let result;
    const wait = [];
    const request = { url: `${origin}${path}`, method: 'GET', mode };
    handlers.get('fetch')({ request, respondWith(promise) { result = Promise.resolve(promise); }, waitUntil(promise) { wait.push(promise); } });
    if (!result) return null;
    await Promise.all(wait);
    return result;
  }

  return {
    prepare,
    fetchFallback,
    caches,
    stores,
    requested,
    setShell(value) { shell = value; },
    setOnline(value) { online = value; },
    failAsset(path) { failedAssets.add(path); },
    setAssetGate(value) { assetGate = value; },
  };
}

test('offline shell activates only after its HTML and every same-origin hashed asset are cached', async () => {
  const worker = createWorker();
  const prepared = await worker.prepare([
    '/assets/app-a.js',
    '/api/private-data',
    'https://third-party.test/resource.js',
    '/assets/app-a.js?token=ignored',
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(prepared)), { cached: true, failures: 0 });
  assert.deepEqual(worker.requested, [
    'https://eylo.test/',
    'https://eylo.test/assets/app-a.js',
  ]);

  worker.setOnline(false);
  const shell = await worker.fetchFallback('/offline', 'navigate');
  assert.equal(shell.status, 200);
  assert.match(await shell.text(), /app-a\.js/);
  const asset = await worker.fetchFallback('/assets/app-a.js');
  assert.equal(await asset.text(), 'asset:/assets/app-a.js');
});

test('failed shell refresh preserves the last complete offline version', async () => {
  const worker = createWorker();
  assert.equal((await worker.prepare()).cached, true);
  const committed = await worker.caches.open((await worker.caches.keys()).find(name => name.startsWith('eylo-offline-shell-v2-')));
  const oldShell = await committed.match('/offline-shell');
  assert.match(await oldShell.text(), /app-a\.js/);

  worker.setShell('<!doctype html><script src="/assets/app-b.js"></script>');
  worker.failAsset('/assets/app-b.js');
  const failed = await worker.prepare();
  assert.equal(failed.cached, false);
  assert.equal(failed.failures, 1);
  assert.equal((await worker.caches.keys()).filter(name => name.startsWith('eylo-offline-shell-v2-')).length, 1);

  worker.setOnline(false);
  const shell = await worker.fetchFallback('/offline', 'navigate');
  assert.equal(shell.status, 200);
  assert.match(await shell.text(), /app-a\.js/);
});

test('overlapping shell preparations serialize so the final active manifest references a complete cache', async () => {
  const worker = createWorker();
  let startAsset;
  const assetStarted = new Promise(resolve => { startAsset = resolve; });
  let releaseAsset;
  const assetBlocked = new Promise(resolve => { releaseAsset = resolve; });
  worker.setAssetGate({ started: startAsset, blocked: assetBlocked });
  const first = worker.prepare();
  await assetStarted;
  worker.setShell('<!doctype html><script src="/assets/app-b.js"></script>');
  const second = worker.prepare();
  releaseAsset();
  assert.equal((await first).cached, true);
  worker.setAssetGate(null);
  assert.equal((await second).cached, true);
  const names = await worker.caches.keys();
  assert.equal(names.filter(name => name.startsWith('eylo-offline-shell-v2-')).length, 1);

  worker.setOnline(false);
  const shell = await worker.fetchFallback('/offline', 'navigate');
  assert.match(await shell.text(), /app-b\.js/);
});

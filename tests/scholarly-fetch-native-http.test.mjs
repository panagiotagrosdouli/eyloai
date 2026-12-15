import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { fetchScholarlyWithDeadline } from '../src/lib/scholarly-fetch-deadline.mjs';

// Native HTTP transport on an ephemeral loopback port, never a live provider.
async function serverFixture(t) {
  const server = createServer((request, response) => {
    if (request.url === '/complete') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ results: [1] }));
      return;
    }
    if (request.url === '/stall-body') {
      response.writeHead(200, { 'content-type': 'text/plain' });
      response.write('partial');
    }
    // /stall-headers intentionally sends nothing.
  });
  t.after(async () => {
    const closed = new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    server.closeAllConnections();
    await closed;
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

test('native fetch aborts an incomplete HTTP body when the deadline expires after headers', { timeout: 5000 }, async t => {
  const origin = await serverFixture(t);
  const deadline = new AbortController();
  const response = await fetchScholarlyWithDeadline(origin + '/stall-body', {}, { deadline: deadline.signal });
  assert.equal(response.status, 200);
  const reader = response.body.getReader();
  const first = await reader.read();
  assert.equal(first.done, false);
  assert.ok(first.value.byteLength > 0);
  deadline.abort(new DOMException('Deadline reached', 'TimeoutError'));
  await assert.rejects(reader.read(), error => ['AbortError', 'TimeoutError'].includes(error?.name));
});

test('native fetch cancels stalled body on caller abort without aborting provider deadline', { timeout: 5000 }, async t => {
  const origin = await serverFixture(t);
  const deadline = new AbortController();
  const caller = new AbortController();
  const response = await fetchScholarlyWithDeadline(origin + '/stall-body', { signal: caller.signal }, { deadline: deadline.signal });
  const reader = response.body.getReader();
  assert.equal((await reader.read()).done, false);
  caller.abort();
  await assert.rejects(reader.read(), { name: 'AbortError' });
  assert.equal(deadline.signal.aborted, false);
});

test('native timeout rejects stalled response headers and permits a complete response', { timeout: 5000 }, async t => {
  const origin = await serverFixture(t);
  const complete = await fetchScholarlyWithDeadline(origin + '/complete', {}, { deadline: AbortSignal.timeout(3000) });
  assert.deepEqual(await complete.json(), { results: [1] });
  await assert.rejects(fetchScholarlyWithDeadline(origin + '/stall-headers', {}, { deadline: AbortSignal.timeout(200) }), { name: 'TimeoutError' });
});

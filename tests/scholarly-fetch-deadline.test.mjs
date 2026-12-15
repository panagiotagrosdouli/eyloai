import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchScholarlyWithDeadline, SCHOLARLY_REQUEST_TIMEOUT_MS } from '../src/lib/scholarly-fetch-deadline.mjs';

const fixture = () => {
  let signal;
  let calls = 0;
  const fetchImpl = async (_url, init) => {
    calls++;
    signal = init.signal;
    // Simulate native fetch's signal-bound response body.
    return new Response(new ReadableStream({
      start(stream) {
        stream.enqueue(new TextEncoder().encode('partial'));
        signal.addEventListener('abort', () => stream.error(signal.reason), {once:true});
      },
    }));
  };
  return {fetchImpl, get signal(){return signal;},get calls(){return calls;}};
};

test('deadline remains attached after headers and rejects a stalled body', async () => {
  const deadline = new AbortController();
  const f = fixture();
  const response = await fetchScholarlyWithDeadline('https://example.invalid/', {}, {fetchImpl:f.fetchImpl,deadline:deadline.signal});
  const body = response.text();
  deadline.abort(new DOMException('Deadline reached','TimeoutError'));
  await assert.rejects(body, {name:'TimeoutError'});
  assert.equal(f.signal.aborted,true);
});
test('caller cancellation still interrupts response consumption after headers', async () => {
  const caller = new AbortController();
  const deadline = new AbortController();
  const f = fixture();
  const response = await fetchScholarlyWithDeadline('https://example.invalid/', {signal:caller.signal}, {fetchImpl:f.fetchImpl,deadline:deadline.signal});
  const body = response.text();
  caller.abort(new DOMException('Cancelled','AbortError'));
  await assert.rejects(body, {name:'AbortError'});
  assert.equal(deadline.signal.aborted,false);
});
test('pre-cancelled or expired requests never dispatch', async () => {
  const controller = new AbortController();
  controller.abort();
  const f = fixture();
  await assert.rejects(fetchScholarlyWithDeadline('https://example.invalid/', {signal:controller.signal}, {fetchImpl:f.fetchImpl}), {name:'AbortError'});
  await assert.rejects(fetchScholarlyWithDeadline('https://example.invalid/', {}, {fetchImpl:f.fetchImpl,deadline:controller.signal}), {name:'AbortError'});
  assert.equal(f.calls,0);
});
test('successful body and request options are preserved without replacing the caller signal', async () => {
  const caller = new AbortController();
  const deadline = new AbortController();
  const response = await fetchScholarlyWithDeadline('https://example.invalid/', {signal:caller.signal,headers:{accept:'application/json'}}, {
    deadline:deadline.signal,
    fetchImpl:async(url,init)=>{
      assert.equal(url,'https://example.invalid/');
      assert.deepEqual(init.headers,{accept:'application/json'});
      assert.notEqual(init.signal,caller.signal);
      return Response.json({results:[1]});
    },
  });
  assert.deepEqual(await response.json(),{results:[1]});
  assert.equal(SCHOLARLY_REQUEST_TIMEOUT_MS,18000);
});

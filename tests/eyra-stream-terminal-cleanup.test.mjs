import test from 'node:test';
import assert from 'node:assert/strict';
import { readEyraEvents, readEyraReply, relayEyraResponse } from '../src/lib/eyra-stream.mjs';

function pendingCancelStream(frames) {
  let cancelled = false;
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(frames));
    },
    cancel() { cancelled = true; return new Promise(() => {}); },
  });
  return { body, get cancelled() { return cancelled; } };
}

const frames = events => events.map(event => 'data: ' + JSON.stringify(event) + '\n\n').join('');
async function promptly(promise) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Stream cleanup waited for cancellation acknowledgement')), 1000); }),
    ]);
  } finally { clearTimeout(timer); }
}

test('browser terminal reply is returned even if the source never acknowledges cancellation', async () => {
  const fixture = pendingCancelStream(frames([{type:'delta',delta:'draft'},{type:'done',text:'final'}]));
  assert.equal(await promptly(readEyraReply(fixture.body)), 'final');
  assert.equal(fixture.cancelled, true);
  assert.equal(fixture.body.locked, false);
});

test('provider terminal response is returned without awaiting source cancellation', async () => {
  const fixture = pendingCancelStream(frames([
    {type:'response.output_text.delta',delta:'draft'},
    {type:'response.completed',response:{status:'completed',id:'fixture',output:[{content:[{type:'output_text',text:'final'}]}]}},
  ]));
  assert.equal((await promptly(relayEyraResponse(fixture.body,()=>{}))).text,'final');
  assert.equal(fixture.cancelled,true);
  assert.equal(fixture.body.locked,false);
});

test('protocol errors stay prompt and release the reader even if cancellation stalls', async () => {
  const fixture = pendingCancelStream('data: {invalid}\n\n');
  await assert.rejects(promptly(readEyraReply(fixture.body)), /invalid response event/);
  assert.equal(fixture.cancelled,true);
  assert.equal(fixture.body.locked,false);
});

test('consumer early exit and response budget overflow release the reader promptly', async () => {
  const fixture = pendingCancelStream(frames([{type:'delta',delta:'draft'}]));
  await promptly((async()=>{ for await(const event of readEyraEvents(fixture.body)) { assert.equal(event.type,'delta'); break; } })());
  assert.equal(fixture.cancelled,true);
  assert.equal(fixture.body.locked,false);
  const oversized = pendingCancelStream(frames([{type:'delta',delta:'x'.repeat(100)}]));
  await assert.rejects(promptly((async()=>{for await(const event of readEyraEvents(oversized.body,10)) void event;})()),/response budget/);
  assert.equal(oversized.cancelled,true);
  assert.equal(oversized.body.locked,false);
});

test('asynchronous cancellation rejection cannot discard confirmed completion', async () => {
  const body = new ReadableStream({
    start(controller) { controller.enqueue(new TextEncoder().encode(frames([{type:'done',text:'final'}]))); },
    cancel() { return Promise.reject(new Error('Cancellation transport failed')); },
  });
  assert.equal(await promptly(readEyraReply(body)),'final');
  assert.equal(body.locked,false);
});

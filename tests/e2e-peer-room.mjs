// Real WebRTC between browser pages with synthetic camera and microphone. Only signalling is replaced.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from 'playwright';

const source = readFileSync(new URL('../src/lib/peer-room.mjs', import.meta.url));
const server = createServer((request, response) => {
  response.setHeader('content-type', request.url === '/peer-room.mjs' ? 'text/javascript' : 'text/html');
  response.end(request.url === '/peer-room.mjs' ? source : '<!doctype html><title>Peer room</title>');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen', '--disable-features=WebRtcHideLocalIpsWithMdns'],
});
try {
  const context = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const join = async name => {
    const page = await context.newPage();
    page.errors = [];
    page.on('pageerror', error => page.errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.evaluate(async name => {
      const { createPeerSdk, RoomEvent } = await import('/peer-room.mjs');
      const client = {
        channel(topic) {
          const bus = new BroadcastChannel(topic);
          let listener;
          return { bus, on(_type, _filter, callback) { listener = callback; return this; },
            subscribe(callback) { bus.onmessage = event => listener(event.data); setTimeout(() => callback('SUBSCRIBED')); return this; },
            send: async message => { bus.postMessage(JSON.parse(JSON.stringify(message))); return 'ok'; } };
        },
        removeChannel: async channel => channel.bus.close(),
      };
      const { Room } = createPeerSdk({ client, name });
      const room = new Room();
      window.room = room; window.chat = []; window.states = []; window.ended = 0;
      room.on(RoomEvent.DataReceived, (data, participant, _kind, topic) => window.chat.push([participant.name, topic, new TextDecoder().decode(data)]));
      room.on(RoomEvent.ConnectionStateChanged, state => window.states.push(state));
      room.on(RoomEvent.RoomEnded, () => { window.ended += 1; });
      await room.connect('', 'topic');
      await Promise.all([room.localParticipant.setMicrophoneEnabled(true), room.localParticipant.setCameraEnabled(true)]);
      // How many people send live, moving pictures and sound to this page.
      window.received = async () => {
        const seen = {};
        for (const peer of room.peers.values()) {
          let frames = 0; let audio = 0;
          (await peer.connection.getStats()).forEach(report => { if (report.type === 'inbound-rtp') { if (report.kind === 'video') frames += report.framesDecoded || 0; else audio += report.packetsReceived || 0; } });
          seen[peer.participant.name] = { frames, audio, sources: [...peer.participant.tracks.keys()].sort() };
        }
        return seen;
      };
    }, name);
    return page;
  };
  const media = (page, names, sources) => page.waitForFunction(async ([names, sources]) => {
    const seen = await window.received();
    return Object.keys(seen).sort().join() === names.join()
      && names.every(name => seen[name].frames > 3 && seen[name].audio > 3 && (!sources[name] || seen[name].sources.join() === sources[name]));
  }, [names, sources || {}], { timeout: 20_000, polling: 250 });

  const ada = await join('Ada');
  const bea = await join('Bea');
  await media(ada, ['Bea'], { Bea: 'camera,microphone' });
  await media(bea, ['Ada'], { Ada: 'camera,microphone' });
  console.log('PASS: two people see and hear each other.');

  const cy = await join('Cy');
  await Promise.all([media(ada, ['Bea', 'Cy']), media(bea, ['Ada', 'Cy']), media(cy, ['Ada', 'Bea'])]);
  console.log('PASS: a third person joins and everyone receives everyone.');

  // Sent straight after joining, possibly before every line is open: it must still arrive.
  await ada.evaluate(() => window.room.localParticipant.publishData(new TextEncoder().encode('hello'), { reliable: true, topic: 'eylo-chat' }));
  for (const page of [bea, cy]) await page.waitForFunction(() => JSON.stringify(window.chat) === JSON.stringify([['Ada', 'eylo-chat', 'hello']]));
  await ada.evaluate(() => window.room.localParticipant.setCameraEnabled(false));
  await bea.waitForFunction(async () => (await window.received()).Ada.sources.join() === 'microphone');
  await ada.evaluate(() => window.room.localParticipant.setCameraEnabled(true));
  await bea.waitForFunction(async () => (await window.received()).Ada.sources.join() === 'camera,microphone');
  // Two changes at the same moment make both sides offer; both must survive.
  await Promise.all([ada, bea].map(page => page.evaluate(() => window.room.localParticipant.setCameraEnabled(false))));
  await Promise.all([ada, bea].map(page => page.evaluate(() => window.room.localParticipant.setCameraEnabled(true))));
  await media(ada, ['Bea', 'Cy'], { Bea: 'camera,microphone' });
  await media(bea, ['Ada', 'Cy'], { Ada: 'camera,microphone' });
  console.log('PASS: chat, camera off and on, and simultaneous changes.');

  await ada.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 320, height: 180 });
    setInterval(() => canvas.getContext('2d').fillRect(Math.random() * 300, 10, 20, 20), 50);
    navigator.mediaDevices.getDisplayMedia = async () => canvas.captureStream(15);
    return window.room.localParticipant.setScreenShareEnabled(true);
  });
  await bea.waitForFunction(async () => (await window.received()).Ada.sources.join() === 'camera,microphone,screen_share');
  await ada.evaluate(() => window.room.localParticipant.setScreenShareEnabled(false));
  await bea.waitForFunction(async () => (await window.received()).Ada.sources.join() === 'camera,microphone');
  console.log('PASS: screen sharing starts and stops.');

  await cy.evaluate(() => window.room.disconnect());
  await ada.waitForFunction(() => window.room.remoteParticipants.size === 1);
  await ada.evaluate(() => window.room.announceEnd());
  await bea.waitForFunction(() => window.ended === 1);
  assert.equal(await cy.evaluate(() => [...window.room.localParticipant.tracks.values()].every(track => track.mediaStreamTrack.readyState === 'ended')), true, 'leaving releases the camera');
  const others = [];
  for (const name of ['D', 'E', 'F', 'G']) others.push(await join(name));
  await ada.waitForFunction(() => window.room.remoteParticipants.size === 5);
  await join('Seventh').then(page => page.waitForFunction(() => window.states.includes('full')));
  assert.equal(await ada.evaluate(() => window.room.remoteParticipants.size), 5);
  console.log('PASS: leaving, ending and the six-person limit.');
  assert.deepEqual([ada, bea, cy, ...others].flatMap(page => page.errors), []);
} finally {
  await browser.close();
  server.close();
}

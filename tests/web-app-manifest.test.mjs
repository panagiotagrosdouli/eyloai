import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('manifest uses base-relative app scope and existing first-party vector icon',async()=>{
 const manifest=JSON.parse(await readFile(new URL('../public/manifest.webmanifest',import.meta.url),'utf8'));
 assert.equal(manifest.id,'./');assert.equal(manifest.start_url,'./');assert.equal(manifest.scope,'./');assert.equal(manifest.display,'standalone');
 assert.equal(manifest.icons[0].src,'brand/eylo-app-icon.svg');
 const icon=await readFile(new URL('../public/'+manifest.icons[0].src,import.meta.url),'utf8');
 assert.match(icon,/viewBox="144 144 512 512"/);assert.match(icon,/width="512" height="512"/);
 assert.doesNotMatch(icon,/<script|<foreignObject|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i);
 const symbol=await readFile(new URL('../public/brand/eylo-identity-symbol.svg',import.meta.url),'utf8');
 const panels=symbol.match(/<path fill="[^"]+" d="[^"]+"\/>/g);
 assert.equal(panels.length,6);
 for(const panel of panels) assert.ok(icon.includes(panel));
 assert.match(icon,/fill="#ffffff"/);
 assert.equal(Object.hasOwn(manifest,'share_target'),false);
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html,/rel="manifest" href="%BASE_URL%manifest\.webmanifest"/);
});
test('installation guidance cannot automatically enable the existing offline worker',async()=>{
 const source=await readFile(new URL('../src/components/settings/MobileInstallGuide.jsx',import.meta.url),'utf8');
 assert.match(source,/display-mode: standalone/);
 assert.doesNotMatch(source,/serviceWorker\.register|Notification\.requestPermission|localStorage\.setItem|caches\.open/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { checkHostedRelease } from '../scripts/verify-hosted-release.mjs';

const SHA = 'a'.repeat(40);
const json = body => Response.json(body);
const stub = (deployment,capabilities) => async url => url.pathname === '/release.json'
  ? json({ git_commit: SHA }) : url.pathname.endsWith('deployment-status') ? json(deployment) : json(capabilities);

test('public production SHA and capabilities are checked without asserting pilot readiness', async()=>{
 const fetchImpl=stub({ deployment_sha:SHA, environment:'production',provenance_verified:true },{ai:true,contact:false,billing:false});
 const r=await checkHostedRelease({expectedSha:SHA,fetchImpl});
 assert.equal(r.decision,'PUBLIC_PROVENANCE_VERIFIED');
 assert.equal(r.results.deployment.ok,true);
 assert.equal(r.results.capabilities.contact,false);
 assert.match(r.note,/NEVER verifies/);
});
test('mismatched deployed revision fails closed',async()=>{
 const fetchImpl=stub({deployment_sha:'b'.repeat(40),environment:'production',provenance_verified:true},{ai:true,contact:false,billing:false});
 const r=await checkHostedRelease({expectedSha:SHA,fetchImpl});
 assert.equal(r.decision,'NO_GO');
 assert.equal(r.results.deployment.ok,false);
});
test('unverified provenance fails even if SHA matches',async()=>{
 const fetchImpl=stub({deployment_sha:SHA,environment:'production',provenance_verified:false},{ai:true,contact:false,billing:false});
 const r=await checkHostedRelease({expectedSha:SHA,fetchImpl});
 assert.equal(r.decision,'NO_GO');
});
test('missing capability flags fail closed',async()=>{
 const fetchImpl=stub({deployment_sha:SHA,environment:'production',provenance_verified:true},{ai:true});
 const r=await checkHostedRelease({expectedSha:SHA,fetchImpl});
 assert.equal(r.decision,'NO_GO');
});
test('non-JSON and fetch failures return sanitized failures',async()=>{
 const fetchImpl=async url=>{if(url.pathname.endsWith('deployment-status'))throw Error('sensitive response string');return {ok:true,headers:{get:()=> 'text/html'}}};
 const r=await checkHostedRelease({expectedSha:SHA,fetchImpl});
 assert.equal(r.decision,'NO_GO');
 assert.ok(!JSON.stringify(r).includes('sensitive response string'));
});
test('only clean HTTPS origins and a full reviewed SHA are accepted',async()=>{
 await assert.rejects(checkHostedRelease({expectedSha:'short'}),/SHA/);
 await assert.rejects(checkHostedRelease({expectedSha:SHA,origin:'http://example.com'}),/HTTPS/);
 await assert.rejects(checkHostedRelease({expectedSha:SHA,origin:'https://example.com/path'}),/HTTPS/);
});

const validDeployment = { deployment_sha: SHA, environment: 'production', provenance_verified: true };
const validFlags = { ai: true, contact: false, billing: false };

test('browser manifest mismatch skips capability checks even when the server reports the right SHA', async () => {
  const calls = [];
  const fallback = stub(validDeployment, validFlags);
  const r = await checkHostedRelease({ expectedSha: SHA, fetchImpl: async (url, options) => {
    calls.push(url.pathname);
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
    return url.pathname === '/release.json' ? json({ git_commit: 'b'.repeat(40) }) : fallback(url);
  } });
  assert.equal(r.decision, 'NO_GO');
  assert.equal(r.results.manifest.ok, false);
  assert.equal(r.results.capabilities.skipped, true);
  assert.equal(calls.includes('/api/capabilities'), false);
});

test('production revision must remain the same after the capability sample', async () => {
  let manifestReads = 0;
  const fallback = stub(validDeployment, validFlags);
  const r = await checkHostedRelease({ expectedSha: SHA, fetchImpl: async url =>
    url.pathname === '/release.json' ? json({ git_commit: ++manifestReads === 1 ? SHA : 'b'.repeat(40) }) : fallback(url) });
  assert.equal(r.results.manifest.ok, true);
  assert.equal(r.results.capabilities.ok, true);
  assert.equal(r.results.postflight_manifest.ok, false);
  assert.equal(r.decision, 'NO_GO');
});

test('oversized, wrong media type and cross-origin responses fail without reflecting bodies', async () => {
  for (const response of [
    () => json({ ...validFlags, privateMarker: 'x'.repeat(70000) }),
    () => new Response(JSON.stringify(validFlags), { headers: { 'content-type': 'application/jsonp' } }),
    () => { const r = json(validFlags); Object.defineProperty(r, 'url', { value: 'https://other.example.org/api/capabilities' }); return r; },
  ]) {
    const fallback = stub(validDeployment, validFlags);
    const r = await checkHostedRelease({ expectedSha: SHA, fetchImpl: async url =>
      url.pathname === '/api/capabilities' ? response() : fallback(url) });
    assert.equal(r.results.capabilities.ok, false);
    assert.equal(r.decision, 'NO_GO');
    assert.ok(!JSON.stringify(r).includes('privateMarker'));
  }
});

test('non-string expected SHA cannot pass validation', async () => {
  await assert.rejects(checkHostedRelease({ expectedSha: [SHA] }), /SHA/);
});


test('capability flags must agree across both samples within the revision bracket', async () => {
  for (const flags of [{...validFlags,ai:false},{...validFlags,contact:true},{...validFlags,billing:true},{ai:true}]) {
    let calls=0;
    const fallback=stub(validDeployment,validFlags);
    const r=await checkHostedRelease({expectedSha:SHA,fetchImpl:async url=>
      url.pathname==='/api/capabilities' ? json(++calls===1?validFlags:flags) : fallback(url)});
    assert.equal(calls,2);
    assert.equal(r.results.capabilities.ok,true);
    assert.equal(r.results.capability_consistency.ok,false);
    assert.equal(r.decision,'NO_GO');
  }
  const r=await checkHostedRelease({expectedSha:SHA,fetchImpl:stub(validDeployment,validFlags)});
  assert.equal(r.results.capability_consistency.ok,true);
  assert.equal(r.decision,'PUBLIC_PROVENANCE_VERIFIED');
});
test('a malformed UTF-8 capability response fails safely even if replacement text would parse',async()=>{
  const prefix=new TextEncoder().encode('{"ai":true,"contact":false,"billing":false,"ignored":"');
  const bytes=new Uint8Array([...prefix,0xff,34,125]);
  const fallback=stub(validDeployment,validFlags);
  const r=await checkHostedRelease({expectedSha:SHA,fetchImpl:async url=>
    url.pathname==='/api/capabilities' ? new Response(bytes,{headers:{'content-type':'application/json'}}) : fallback(url)});
  assert.equal(r.results.capabilities.ok,false);
  assert.equal(r.decision,'NO_GO');
});

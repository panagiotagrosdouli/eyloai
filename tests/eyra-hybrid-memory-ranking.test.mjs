import test from 'node:test';
import assert from 'node:assert/strict';
import { rankHybridMemory } from '../server/eyra-hybrid-memory-ranking.mjs';
const owner = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const revision = 'a'.repeat(64);
const consentEpoch = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const now = Date.parse('2026-12-15T12:00:00Z');
const id = n => `bbbbbbbb-bbbb-4bbb-8bbb-${String(n).padStart(12,'0')}`;
const row = (n, lexicalScore, vector, extra = {}) => ({ id:id(n), user_id:owner, revision, provenance:'user_asserted', expires_at:'2027-01-01T00:00:00Z', lexicalScore, embedding:{model:'fixture-v1',consentEpoch,revision,vector}, ...extra });
const options = { ownerId:owner, memoryConsent:true, semanticConsent:true, consentEpoch, queryEmbedding:{model:'fixture-v1',consentEpoch,vector:[1,0]}, minCosine:0.5, now };
const run = (candidates, extra = {}) => rankHybridMemory({...options,candidates,...extra});
test('rank fusion rewards agreement and retains semantic-only matches', () => {
  const result = run([row(1,9,[0,1]),row(2,7,[1,0]),row(3,0,[0.8,0.6]),row(4,0,[-1,0])]);
  assert.equal(result.mode,'hybrid');
  assert.equal(result.matches[0].id,id(2));
  assert.deepEqual(new Set(result.matches.map(r=>r.id)),new Set([id(1),id(2),id(3)]));
  assert.equal(result.matches[0].lexicalRank,2);
  assert.equal(result.matches[0].semanticRank,1);
  assert.ok(result.matches.every(r=>r.provenance==='user_asserted_not_verified_scientific_evidence'));
});
test('consent off suppresses all candidates and semantic opt-out does not inspect vectors', () => {
  assert.deepEqual(run(null,{memoryConsent:false}).matches,[]);
  const candidate=row(1,1,[1,0]);
  Object.defineProperty(candidate,'embedding',{get(){throw Error('must not inspect');}});
  const result=run([candidate],{semanticConsent:false,queryEmbedding:{vector:null}});
  assert.equal(result.mode,'lexical');
  assert.equal(result.matches[0].semanticRank,null);
  assert.deepEqual(run([row(1,0,[1,0])],{semanticConsent:false}).matches,[]);
});
test('expired entries, stale revisions, wrong model and dimensions cannot yield semantic matches', () => {
  const result=run([row(1,0,[1,0],{expires_at:new Date(now).toISOString()}),row(2,1,[1,0],{embedding:{model:'fixture-v1',consentEpoch,revision:'b'.repeat(64),vector:[1,0]}}),row(3,0,[1,0],{embedding:{model:'other',consentEpoch,revision,vector:[1,0]}}),row(4,0,[1,0,0]),row(5,0,[0,0]),row(6,0,[NaN,1])]);
  assert.deepEqual(result.matches.map(r=>r.id),[id(2)]);
  assert.equal(result.matches[0].semanticRank,null);
  assert.deepEqual(result.omitted,{expired:1,unusableEmbedding:5});
});
test('foreign, duplicate and malformed candidates fail closed', () => {
  for(const rows of [[row(1,1,[1,0],{user_id:id(9)})],[row(1,1,[1,0]),row(1,1,[1,0],{id:id(1).toUpperCase()})],Array(1),[row(1,-1,[1,0])],[row(1,1,[1,0],{revision:'invalid'})],[row(1,1,[1,0],{provenance:'model'})],Array(251).fill(row(1,1,[1,0]))]) assert.throws(()=>run(rows),/candidate/i);
});
test('query policy rejects invalid vectors, thresholds and budgets', () => {
  for(const vector of [[0,0],[1,Infinity],Array(2),[1],Array(3073).fill(1)]) assert.throws(()=>run([],{queryEmbedding:{model:'fixture-v1',consentEpoch,vector}}),/semantic query/);
  for(const minCosine of [null,0,1.1,NaN]) assert.throws(()=>run([],{minCosine}),/semantic query/);
  assert.throws(()=>run([],{limit:6}),/ranking policy/);
});
test('ties are deterministic and scores remain finite at extreme vector scales', () => {
  const rows=[row(2,1,[1e308,1e308]),row(1,1,[1e-300,1e-300])];
  const queryEmbedding={model:'fixture-v1',consentEpoch,vector:[1,1]};
  const first=run(rows,{queryEmbedding}),second=run([...rows].reverse(),{queryEmbedding});
  assert.deepEqual(first,second);
  assert.deepEqual(first.matches.map(r=>r.id),[id(1),id(2)]);
  assert.ok(first.matches.every(r=>Number.isFinite(r.score)&&Math.abs(r.cosine-1)<1e-12));
});
test('missing query embedding is explicitly lexical; result contains no raw private content or vector', () => {
  const result=run([row(1,1,[1,0],{content:'private fixture'})],{queryEmbedding:null});
  assert.equal(result.mode,'lexical');
  assert.doesNotMatch(JSON.stringify(result),/private fixture|embedding|vector/);
});
test('revocation followed by new consent excludes old vectors and stale query embeddings', () => {
  const oldEpoch = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const old = row(1,1,[1,0],{embedding:{model:'fixture-v1',consentEpoch:oldEpoch,revision,vector:[1,0]}});
  const result = run([old,row(2,0,[1,0])]);
  assert.equal(result.matches.find(r=>r.id===id(1)).semanticRank,null);
  assert.equal(result.matches.find(r=>r.id===id(2)).semanticRank,1);
  assert.equal(result.omitted.unusableEmbedding,1);
  assert.throws(()=>run([],{consentEpoch:null}),/semantic query/);
  assert.throws(()=>run([],{queryEmbedding:{model:'fixture-v1',consentEpoch:oldEpoch,vector:[1,0]}}),/semantic query/);
});

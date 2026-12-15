import { rankHybridMemory } from '../server/eyra-hybrid-memory-ranking.mjs';
import { performance } from 'node:perf_hooks';

// Synthetic vector fixtures, NOT embeddings from a trained model or real users.
const ownerId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const revision = 'a'.repeat(64);
const consentEpoch = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const id = n => `bbbbbbbb-bbbb-4bbb-8bbb-${String(n).padStart(12,'0')}`;
const dimensions = 128;
const vector = (a,b) => [a,b,...Array(dimensions-2).fill(0)];
const candidates = Array.from({length:250}, (_,i) => ({
  id:id(i+1), user_id:ownerId, revision, provenance:'user_asserted', expires_at:'2027-01-01T00:00:00Z',
  lexicalScore:i===0?10:i===2?9:0,
  embedding:{model:'synthetic-fixture-v1',consentEpoch,revision,vector:i===0?vector(1,0):i===1?vector(0.9,0.1):vector(0,1)},
}));
const common = {ownerId,memoryConsent:true,candidates,now:Date.parse('2026-12-15T12:00:00Z'),limit:2};
const relevant = new Set([id(1),id(2)]);
const recall = result => result.matches.filter(row=>relevant.has(row.id)).length/relevant.size;
const modes = {lexical:{semanticConsent:false},hybrid:{semanticConsent:true,consentEpoch,queryEmbedding:{model:'synthetic-fixture-v1',consentEpoch,vector:vector(1,0)},minCosine:0.5}};
const results = Object.fromEntries(Object.entries(modes).map(([name,extra]) => {
  const options={...common,...extra};
  for(let i=0;i<5;i++)rankHybridMemory(options);
  const times=[];
  let result;
  for(let i=0;i<30;i++){
    const start=performance.now();
    result=rankHybridMemory(options);
    times.push(performance.now()-start);
  }
  times.sort((a,b)=>a-b);
  return [name,{recall_at_2:recall(result),latency_p50_ms:times[14],latency_p95_ms:times[28]}];
}));
console.log(JSON.stringify({fixture:'synthetic vectors and predetermined labels only',candidates:candidates.length,dimensions,repetitions:30,results},null,2));
if(results.lexical.recall_at_2!==0.5||results.hybrid.recall_at_2!==1)process.exitCode=1;

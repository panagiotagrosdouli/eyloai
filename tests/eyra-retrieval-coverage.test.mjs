import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { retrievalCoverageIncomplete, retrievalCoverageNotice } from '../src/lib/eyra-retrieval-coverage.mjs';
import { snapshotPayload, conversationExport } from '../src/lib/eyra-snapshot.mjs';
import { restoreEyraConversationMessages } from '../src/lib/eyra-cloud-history-restore.mjs';
test('unavailable, partial and unconfirmed provider coverage cannot be hidden by other successful records',()=>{
 const full={papers:{status:[{status:'available'}]},funding:{partial_results:false}};
 assert.equal(retrievalCoverageIncomplete(full,0),false);
 for(const groups of [{papers:{status:[]}},{papers:{status:[{status:'available'},{status:'unavailable'}]}},{funding:{items:[]}},{funding:{partial_results:true}}])assert.equal(retrievalCoverageIncomplete(groups,0),true);
 assert.equal(retrievalCoverageIncomplete(full,1),true);
 assert.equal(retrievalCoverageNotice({attempted:false,coverageIncomplete:true}),'');
 assert.equal(retrievalCoverageNotice({attempted:true,coverageIncomplete:'true'}),'');
 assert.equal(retrievalCoverageNotice({attempted:true,coverageIncomplete:false}),'');
});
test('retrieval limitation persists across canonical snapshot, cloud restore and export',()=>{
 const notice=retrievalCoverageNotice({attempted:true,coverageIncomplete:true});
 const source={id:'P1',url:'https://example.org/paper',title:'Paper'};
 const messages=[{role:'user',content:'Find research',timestamp:100},{role:'eyra',content:notice+'\n\nRetrieved evidence [P1].',timestamp:101,sources:[source]}];
 const payload=snapshotPayload('Research',messages);
 const restored=restoreEyraConversationMessages(payload.p_messages.map(m=>({role:m.role,content:{text:m.text},sources:m.sources,created_date:'2026-12-17T12:00:00Z'})));
 assert.equal(restored[1].content,messages[1].content);
 assert.match(conversationExport('Research',restored).messages[1].content,/not an exhaustive search/);
 assert.equal(restored[1].sources[0].id,'P1');
});
test('both synthesized and fallback Command Center answers prepend the independently derived notice',()=>{
 const ui=readFileSync(new URL('../src/components/eyra/EyraCommandCenter.jsx',import.meta.url),'utf8');
 assert.ok(ui.includes('coverageIncomplete: retrievalCoverageIncomplete(groups, failedCount)'));
 assert.ok(ui.includes('const answer = [retrievalCoverageNotice(evidence), baseAnswer,'));
 assert.ok(ui.includes('content: [retrievalCoverageNotice(evidence), fallbackContent,'));
});

test('unknown failure counts and missing provider outcomes cannot imply complete coverage', () => {
  const full = { papers: { status: [{ status: 'available' }] } };
  for (const count of [undefined, null, NaN, -1, 0.5, '0', Infinity]) {
    assert.equal(retrievalCoverageIncomplete(full, count), true);
  }
  for (const groups of [undefined, null, {}, [], 'available']) {
    assert.equal(retrievalCoverageIncomplete(groups, 0), true);
  }
  assert.equal(retrievalCoverageIncomplete(full, 0), false);
});

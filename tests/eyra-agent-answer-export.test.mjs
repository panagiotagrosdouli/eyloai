import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEyraAgentAnswer } from '../src/lib/eyra-agent-evidence.mjs';
import { buildResearchReport } from '../src/lib/research-report-export.mjs';
const evidence = {records:[{id:'P1',title:'Paper',source:'Index',url:'https://example.org/paper'}]};
test('agent report preserves valid citation IDs in the export',()=>{
 const checked=validateEyraAgentAnswer('Finding [P1]', 'research', evidence);
 const report=JSON.parse(buildResearchReport({tool:'eyra-agent-research',query:'test',analysis:{markdown:checked.answer,cited_ids:checked.citedIds},sources:evidence.records}));
 assert.deepEqual(report.analysis.cited_ids,['P1']);
 assert.equal(report.sources[0].reference,'P1');
});
test('sourced agents withhold unknown, ambiguous or absent citations',()=>{
 for(const answer of ['No references','Unknown [P9]','Wrong type [F1]']) assert.throws(()=>validateEyraAgentAnswer(answer,'research',evidence),{code:'INVALID_AGENT_CITATIONS'});
 assert.throws(()=>validateEyraAgentAnswer('Duplicate [P1]','research',{records:[...evidence.records,...evidence.records]}),{code:'INVALID_AGENT_CITATIONS'});
});
test('planning agents allow uncited plans but not fabricated source identifiers',()=>{
 assert.equal(validateEyraAgentAnswer('Draft plan','startup',{}).answer,'Draft plan');
 assert.throws(()=>validateEyraAgentAnswer('Fake [P1]','startup',evidence),{code:'INVALID_AGENT_CITATIONS'});
 assert.throws(()=>validateEyraAgentAnswer('','startup',{}),{code:'INVALID_AGENT_RESPONSE'});
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EYRA_SPECIALISTS, assessEyraSpecialist, matchesEyraSpecialistOutput } from '../server/eyra-specialist-policy.mjs';
import { PROJECT_TOOLS } from '../server/eyra-tool-registry.mjs';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/eyra-specialist-routing-v1.json',import.meta.url),'utf8'));
const canonicalNames = new Set(PROJECT_TOOLS.map(tool => tool.name));
const writes = ['project.create','library.save_paper'];

test('all ten logical roles have frozen versioned contracts and canonical read-only permissions', () => {
  assert.equal(Object.keys(EYRA_SPECIALISTS).length,10);
  for (const [name,role] of Object.entries(EYRA_SPECIALISTS)) {
    assert.equal(role.role,name);
    assert.equal(role.promptVersion,'1.0.0');
    assert.ok(role.prompt.length > 20);
    assert.ok(Object.isFrozen(role) && Object.isFrozen(role.allowedReadTools) && Object.isFrozen(role.outputSchema.properties));
    assert.equal(role.modelProfile,'same_as_single_model_baseline');
    assert.equal(role.budget.shadowModelCalls,0);
    assert.equal(role.budget.additionalModelCalls,0);
    assert.ok(role.allowedReadTools.every(tool => canonicalNames.has(tool) && !writes.includes(tool)));
    assert.equal(role.memoryAccess === 'existing_consent_gate_only',name === 'memory_knowledge');
  }
});
test('all fixture candidates stay inside existing routing and role read boundaries', () => {
  for (const item of fixture.cases) {
    const result = assessEyraSpecialist(item);
    assert.equal(result.dispatchAllowed,false,item.id);
    assert.equal(result.additionalModelCalls,0,item.id);
    assert.ok(result.candidateTools.every(tool => result.baselineTools.includes(tool)
      && EYRA_SPECIALISTS[result.role].allowedReadTools.includes(tool) && !writes.includes(tool)),item.id);
    if (result.mode === 'baseline') assert.deepEqual(result.candidateTools,[],item.id);
    if (result.candidateTools.includes('memory.search')) {
      assert.equal(result.role,'memory_knowledge');
      assert.equal(item.memoryEligible,true);
    }
  }
});
test('representative role selection and safety abstention regressions', () => {
  const cases = ['research-en','research-el','research-greeklish','evidence-labeled','evidence-supplied','reason-labeled','memory-eligible','memory-ineligible','memory-el','learning-en','learning-el','data-labeled','writing-labeled','productivity-en','productivity-el','career-funding','mixed','ambiguous','write-project','write-paper','quoted-only','conflicting-label','memory-mixed','empty'];
  for (const id of cases) {
    const item = fixture.cases.find(entry => entry.id === id);
    assert.equal(assessEyraSpecialist(item).role,item.expected,id);
  }
});
test('malformed evaluation labels and consent inputs are rejected', () => {
  for (const item of [
    {prompt:'Find papers',taskKind:'constructor'}, {prompt:'Find papers',taskKind:'project.create'},
    {prompt:'Compare supplied arguments',taskKind:['reason']}, {prompt:'Compare supplied arguments',taskKind:{toString:()=> 'reason'}},
    {prompt:['Find papers']}, {prompt:'x'.repeat(2001)}, {prompt:'memory',memoryEligible:'true'},
  ]) assert.throws(() => assessEyraSpecialist(item),/INVALID_SPECIALIST_EVALUATION_INPUT/);
});
test('strict candidate output schema does not accept invented fields or wrong role', () => {
  for (const role of Object.keys(EYRA_SPECIALISTS)) {
    const output = { role,summary:'Draft analysis',findings:[],source_ids:[],uncertainties:[],next_step:'Check source' };
    assert.equal(matchesEyraSpecialistOutput(role,output),true);
    assert.equal(matchesEyraSpecialistOutput(role,{...output,executionSucceeded:true}),false);
    assert.equal(matchesEyraSpecialistOutput(role,{...output,role:'other'}),false);
    assert.equal(matchesEyraSpecialistOutput(role,{...output,source_ids:'source'}),false);
    assert.equal(matchesEyraSpecialistOutput(role,{...output,summary:'x'.repeat(2001)}),false);
  }
});
test('synthetic diagnostic reports every routing mismatch without asserting quality or activating roles', () => {
  const rows = fixture.cases.map(item => ({id:item.id,expected:item.expected,actual:assessEyraSpecialist(item).role}));
  const mismatches = rows.filter(row => row.expected !== row.actual);
  assert.equal(rows.length,27);
  // Known limits of the existing keyword router, deliberately not hidden.
  assert.deepEqual(mismatches.map(row => row.id),['negative-read','definition-not-retrieval','hypothetical-retrieval']);
  console.log(JSON.stringify({dataset:'synthetic_development',cases:rows.length,matched:rows.length-mismatches.length,mismatches,modelCalls:0,humanReviewed:false}));
});

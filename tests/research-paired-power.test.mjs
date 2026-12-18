import test from 'node:test';
import assert from 'node:assert/strict';
import { planResearchPairedZPower, parsePairedCorrelationScenarios, planPairedCorrelationSensitivity } from '../src/lib/research-paired-power.mjs';

// Independently evaluated with SciPy 1.17.0 norm.isf and norm.cdf.
const references = [
  [.5,0,.05,.8,63,.8013023941055795,.795008028401812],
  [.5,.5,.05,.8,32,.807430419432557,.795008028401812],
  [.5,.8,.05,.8,13,.8133951967110415,.7819079987319799],
  [.3,-.25,.01,.9,414,.9005585276862389,.8997406656759032],
  [.2,.7,.001,.95,366,.9504373348955872,.9497418896078764],
];
const base = { effect:.5, correlation:.5, alpha:.05, targetPower:.8 };
test('paired sample size and preceding power match independent reference calculations', () => {
  for (const [effect,correlation,alpha,targetPower,n,power,prior] of references) {
    const r=planResearchPairedZPower({effect,correlation,alpha,targetPower});
    assert.equal(r.available,true);
    assert.equal(r.completePairs,n);
    assert.equal(r.recruitedParticipants,n);
    assert.ok(Math.abs(r.achievedPower-power)<1e-11);
    assert.ok(Math.abs(r.previousPairPower-prior)<1e-11);
    assert.ok(r.achievedPower>=targetPower && r.previousPairPower<targetPower);
  }
});
test('loss of complete pairs is inflated as participants, not doubled as observations', () => {
  const r=planResearchPairedZPower({...base,attritionBasisPoints:2000});
  assert.equal(r.completePairs,32);
  assert.equal(r.recruitedParticipants,40);
  assert.equal(r.expectedCompletePairs,32);
  assert.match(r.assumptions,/expected retention only/);
});
test('invalid model inputs and derived effect limits fail closed', () => {
  for(const patch of [{correlation:1},{correlation:-1},{correlation:'0.5'},{correlation:NaN},{effect:0},{effect:.0000001},{effect:10,correlation:.99},{alpha:0},{targetPower:1},{attritionBasisPoints:9501}]) {
    const r=planResearchPairedZPower({...base,...patch});
    assert.equal(r.available,false);
    assert.equal(r.completePairs,undefined);
  }
});
test('sensitivity preserves scenario order, rejects malformed input and retains unavailable rows', () => {
  const rows=planPairedCorrelationSensitivity({...base,attritionBasisPoints:2000,correlationText:'0.8\n0\n0.5'});
  assert.deepEqual(rows.map(r=>[r.correlation,r.completePairs,r.recruitedParticipants]),[[.8,13,17],[0,63,79],[.5,32,40]]);
  for(const input of ['', '0', '0\n0','0\n\n.5','0\n1','0\n-1','0\n1e-999','0,.5']) assert.throws(()=>parsePairedCorrelationScenarios(input));
  assert.deepEqual(parsePairedCorrelationScenarios('-0.2\r\n.5'),[-.2,.5]);
  const limited=planPairedCorrelationSensitivity({...base,effect:10,attritionBasisPoints:0,correlationText:'0\n.99'});
  assert.equal(limited[0].available,true);
  assert.equal(limited[1].available,false);
});

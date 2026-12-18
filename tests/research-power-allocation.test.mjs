import test from 'node:test';
import assert from 'node:assert/strict';
import { planResearchAllocatedZPower, planResearchZPower } from '../src/lib/research-data-power.mjs';

// Independently evaluated with SciPy 1.17.0 norm.isf and norm.cdf.
const references = [
  [1,2,.5,.05,.8,48,96,.8074304194325569,.7992229067304795],
  [2,1,.5,.05,.8,96,48,.8074304194325569,.7992229067304795],
  [1,3,.2,.05,.9,351,1053,.9006095745830989,.8997989711095303],
  [2,3,.8,.01,.95,48,72,.9570488807723387,.9481343042411062],
];
test('exact allocation and attained power match independent reference vectors', () => {
  for (const [allocationA,allocationB,effect,alpha,targetPower,nA,nB,power,prior] of references) {
    const result = planResearchAllocatedZPower({ allocationA,allocationB,effect,alpha,targetPower });
    assert.equal(result.available,true);
    assert.equal(result.nA,nA);
    assert.equal(result.nB,nB);
    assert.equal(result.total,nA+nB);
    assert.equal(result.nA*allocationB,result.nB*allocationA);
    assert.ok(Math.abs(result.achievedPower-power)<1e-11);
    assert.ok(Math.abs(result.previousBlockPower-prior)<1e-11);
    assert.ok(result.achievedPower>=targetPower && result.previousBlockPower<targetPower);
  }
});
test('equivalent ratios normalize and equal allocation agrees with existing planner', () => {
  assert.deepEqual(planResearchAllocatedZPower({allocationA:2,allocationB:4}),planResearchAllocatedZPower({allocationA:1,allocationB:2}));
  for (const settings of [{},{effect:.2,targetPower:.9},{alpha:.01,effect:.8,targetPower:.95}]) {
    const a=planResearchAllocatedZPower(settings), b=planResearchZPower(settings);
    assert.equal(a.nA,b.perGroup);
    assert.equal(a.nB,b.perGroup);
    assert.ok(Math.abs(a.achievedPower-b.achievedPower)<1e-12);
  }
});
test('minimum group size and previous allocation block are explicit', () => {
  const result=planResearchAllocatedZPower({effect:10,allocationA:1,allocationB:20});
  assert.equal(result.available,true);
  assert.equal(result.nA,2);
  assert.equal(result.nB,40);
  assert.equal(result.previousBlockPower,null);
  assert.equal(result.blocks,result.minimumBlocks);
});
test('invalid ratios, numeric domains and unreachable power fail closed', () => {
  for(const settings of [{allocationA:0},{allocationB:21},{allocationA:1.5},{allocationA:'2'},{allocationB:Infinity},{effect:0},{effect:.000001},{effect:'0.5'},{alpha:0},{targetPower:1},{targetPower:NaN}]) {
    const result=planResearchAllocatedZPower(settings);
    assert.equal(result.available,false);
    assert.equal(result.nA,undefined);
  }
});

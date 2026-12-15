import test from 'node:test';
import assert from 'node:assert/strict';
import { planResearchClusterZPower } from '../src/lib/research-cluster-power.mjs';

// Independently evaluated with SciPy 1.17.0 norm.isf/sf/cdf, at cluster-level noncentrality.
const references = [
  [.5,10,.05,.05,.8,1.45,10,.835502227875849,.7954475265448309],
  [.2,20,.1,.05,.9,2.9,77,.9030240027330377,.8993304014030687],
  [.8,8,0,.01,.95,1,7,.9512779358667731,.9104213589673705],
  [.3,50,.02,.001,.99,1.98,28,.9906191943269217,.9877307149309517],
];
const base = { effect:.5, clusterSize:10, icc:.05, alpha:.05, targetPower:.8 };
test('cluster power matches independent reference vectors and exact complete-cluster counts', () => {
  for(const [effect,clusterSize,icc,alpha,targetPower,de,k,power,prior] of references) {
    const r=planResearchClusterZPower({effect,clusterSize,icc,alpha,targetPower});
    assert.equal(r.available,true);
    assert.ok(Math.abs(r.designEffect-de)<1e-12);
    assert.equal(r.clustersPerArm,k);
    assert.equal(r.totalClusters,k*2);
    assert.equal(r.totalParticipants,k*2*clusterSize);
    assert.ok(Math.abs(r.achievedPower-power)<1e-11);
    assert.ok(Math.abs(r.previousClusterPower-prior)<1e-11);
    assert.ok(r.achievedPower>=targetPower && r.previousClusterPower<targetPower);
  }
});
test('higher ICC requires no fewer clusters, and cluster floor is explicit', () => {
  const counts=[0,.05,.1,.5,.99].map(icc=>planResearchClusterZPower({...base,icc}).clustersPerArm);
  counts.forEach((value,i)=>{ if(i)assert.ok(value>=counts[i-1]); });
  const r=planResearchClusterZPower({...base,effect:2,icc:0});
  assert.equal(r.clustersPerArm,2);
  assert.equal(r.previousClusterPower,null);
});
test('unsupported models and input domains return unavailable without numeric plans', () => {
  for(const patch of [{icc:-.01},{icc:1},{icc:NaN},{icc:'0.1'},{clusterSize:1},{clusterSize:1001},{clusterSize:2.5},{effect:0},{effect:.0000001},{effect:10,icc:0},{alpha:0},{targetPower:1}]) {
    const r=planResearchClusterZPower({...base,...patch});
    assert.equal(r.available,false);
    assert.equal(r.totalParticipants,undefined);
  }
});

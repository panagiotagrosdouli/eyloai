import test from 'node:test';
import assert from 'node:assert/strict';
import { parseClusterIccScenarios, planClusterIccSensitivity } from '../src/lib/research-cluster-sensitivity.mjs';
const base = { effect:.5, clusterSize:10, alpha:.05, targetPower:.8 };
test('ICC scenarios preserve entered order and match independently computed cluster counts', () => {
  const rows = planClusterIccSensitivity({...base,iccText:'0.1\n0\n0.05'});
  assert.deepEqual(rows.map(row=>[row.icc,row.clustersPerArm,row.totalParticipants]),[[.1,12,240],[0,7,140],[.05,10,200]]);
});
test('rejects invalid ICCs and shared assumptions without silent omissions', () => {
  for(const text of ['','0','0\n0','0\n\n.1','0\n1','0\n1e-999','0\n-0.1','0,.1']) assert.throws(()=>parseClusterIccScenarios(text));
  assert.deepEqual(parseClusterIccScenarios('0\r\n1e-1'),[0,.1]);
  for(const patch of [{effect:0},{clusterSize:1},{alpha:0},{targetPower:1}]) assert.throws(()=>planClusterIccSensitivity({...base,...patch,iccText:'0\n.1'}));
});
test('unavailable scenario remains explicit alongside feasible scenario', () => {
  const rows=planClusterIccSensitivity({...base,effect:5,iccText:'0\n.9'});
  assert.equal(rows[0].available,false);
  assert.equal(rows[0].totalParticipants,undefined);
  assert.equal(rows[1].available,true);
});

test('whole-cluster attrition is held fixed across ICC sensitivity scenarios', () => {
  const rows=planClusterIccSensitivity({...base,clusterAttritionBasisPoints:2000,iccText:'0.1\n0\n0.05'});
  assert.deepEqual(rows.map(row=>[row.clustersPerArm,row.recruitedClustersPerArm,row.totalParticipantsToRecruit]),[[12,15,300],[7,9,180],[10,13,260]]);
  assert.ok(rows.every(row=>row.clusterAttritionBasisPoints===2000));
  assert.throws(()=>planClusterIccSensitivity({...base,clusterAttritionBasisPoints:9501,iccText:'0\n.1'}));
});

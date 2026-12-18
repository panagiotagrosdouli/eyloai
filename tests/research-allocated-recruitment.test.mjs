import test from 'node:test';
import assert from 'node:assert/strict';
import { planAllocatedRecruitment } from '../src/lib/research-allocated-recruitment.mjs';

const base = { nA: 48, nB: 96, allocationA: 1, allocationB: 2, attritionA: 2000, attritionB: 1000 };
test('differential attrition preserves recruitment ratio and meets both expected retention targets', () => {
  const r = planAllocatedRecruitment(base);
  assert.equal(r.recruitedA, 60);
  assert.equal(r.recruitedB, 120);
  assert.equal(r.totalRecruitment, 180);
  assert.equal(r.expectedRetainedA, 48);
  assert.equal(r.expectedRetainedB, 108);
  assert.match(r.assumptions, /not a probability guarantee/);
});
test('reduced ratios and zero attrition are exact', () => {
  const r = planAllocatedRecruitment({ ...base, allocationA: 2, allocationB: 4, attritionA: 0, attritionB: 0 });
  assert.deepEqual([r.allocationA,r.allocationB,r.recruitedA,r.recruitedB], [1,2,48,96]);
});
test('minimal allocation blocks meet both targets, including extreme supported attrition', () => {
  for (const [a,b] of [[1,1],[1,2],[3,5],[20,1]]) for (const n of [2,48,50000]) for (const attritionA of [0,1,3333,9500]) for (const attritionB of [0,2000,9500]) {
    const nA = a*n, nB = b*n;
    const r = planAllocatedRecruitment({nA,nB,allocationA:a,allocationB:b,attritionA,attritionB});
    const retainA = 10000-attritionA, retainB = 10000-attritionB;
    assert.equal(r.recruitedA*b,r.recruitedB*a);
    assert.ok(r.recruitedA*retainA >= nA*10000);
    assert.ok(r.recruitedB*retainB >= nB*10000);
    assert.ok((r.recruitedA-r.allocationA)*retainA < nA*10000 || (r.recruitedB-r.allocationB)*retainB < nB*10000);
  }
});
test('invalid sizes, ratios and attrition fail closed', () => {
  for (const patch of [{nA:1},{nB:1000001},{nA:48.5},{nB:95},{allocationA:0},{allocationB:21},{allocationA:'1'},{attritionA:-1},{attritionB:9501},{attritionA:NaN},{attritionB:2.5}]) assert.throws(()=>planAllocatedRecruitment({...base,...patch}));
});

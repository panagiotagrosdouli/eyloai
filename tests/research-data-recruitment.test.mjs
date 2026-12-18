import test from 'node:test';
import assert from 'node:assert/strict';
import { parseResearchAttritionPercent, planResearchRecruitment } from '../src/lib/research-data-recruitment.mjs';

test('decimal percentages map to exact basis points', () => {
  for (const [text, expected] of [['0',0],['0.01',1],['10.1',1010],['20.00',2000],[' 95 ',9500]]) assert.equal(parseResearchAttritionPercent(text), expected);
  for (const text of ['', 'NaN','-1','95.01','1e1','0.001','100',null]) assert.throws(() => parseResearchAttritionPercent(text));
});
test('recruitment inflates each group separately and rounds upward', () => {
  const result = planResearchRecruitment({analyzablePerGroup:63,groups:2,attritionBasisPoints:2000});
  assert.equal(result.recruitedPerGroup,79);
  assert.equal(result.totalRecruitment,158);
  assert.equal(result.expectedRetainedPerGroup,63.2);
  assert.equal(planResearchRecruitment({analyzablePerGroup:32,groups:1,attritionBasisPoints:0}).totalRecruitment,32);
});
test('sample inflation is minimal and never undershoots the expected target', () => {
  for (const n of [2,32,63,526,1000000]) for (const bps of [0,1,1000,2000,3333,9500]) {
    const result = planResearchRecruitment({analyzablePerGroup:n,groups:2,attritionBasisPoints:bps});
    assert.ok(result.recruitedPerGroup*(10000-bps)>=n*10000);
    assert.ok((result.recruitedPerGroup-1)*(10000-bps)<n*10000);
  }
});
test('invalid group counts, sizes and attrition assumptions are rejected', () => {
  const base={analyzablePerGroup:63,groups:2,attritionBasisPoints:2000};
  for (const patch of [{groups:3},{groups:'2'},{analyzablePerGroup:0},{analyzablePerGroup:2.5},{analyzablePerGroup:1000001},{attritionBasisPoints:10000},{attritionBasisPoints:-1},{attritionBasisPoints:.5},{attritionBasisPoints:NaN}]) assert.throws(()=>planResearchRecruitment({...base,...patch}));
});

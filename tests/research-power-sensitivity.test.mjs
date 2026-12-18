import test from 'node:test';
import assert from 'node:assert/strict';
import { parseResearchSensitivityEffects, planResearchPowerSensitivity } from '../src/lib/research-power-sensitivity.mjs';
const base = { effects:[.2,.5,.8], design:'two-independent', alpha:.05, targetPower:.8, attritionBasisPoints:2000 };
test('sensitivity rows match independently evaluated SciPy normal power and recruitment', () => {
  const rows = planResearchPowerSensitivity(base).rows;
  const expected = [[393,492,.8005559137898353],[63,79,.8013023941055797],[25,32,.8074304194325572]];
  rows.forEach((row,i) => {
    assert.equal(row.available,true);
    assert.equal(row.effect,base.effects[i]);
    assert.equal(row.analyzablePerGroup,expected[i][0]);
    assert.equal(row.recruitedPerGroup,expected[i][1]);
    assert.equal(row.totalRecruitment,expected[i][1]*2);
    assert.ok(Math.abs(row.achievedPower-expected[i][2])<1e-11);
  });
});
test('unsupported scenarios stay visible without invented numeric results', () => {
  const rows = planResearchPowerSensitivity({...base,effects:[.000001,.5]}).rows;
  assert.equal(rows[0].available,false);
  assert.match(rows[0].reason,/supported limit/);
  assert.equal(rows[0].totalRecruitment,undefined);
  assert.equal(rows[1].available,true);
});
test('parser rejects duplicates, blanks, malformed or out-of-domain effects', () => {
  assert.deepEqual(parseResearchSensitivityEffects('.2\r\n0.5\n8e-1'),base.effects);
  for(const text of ['','.2','.2\n.2','.2\n\n.5','.2\n0','.2\n11','.2, .5','.2\n1e-999',Array(11).fill('.2').join('\n')]) assert.throws(()=>parseResearchSensitivityEffects(text));
});
test('invalid shared assumptions and malformed scenario arrays fail closed', () => {
  for(const patch of [{effects:new Array(2)},{effects:[.2,'0.5']},{effects:[.2,Infinity]},{alpha:0},{targetPower:1},{design:'paired-t'},{attritionBasisPoints:10000}]) assert.throws(()=>planResearchPowerSensitivity({...base,...patch}));
});

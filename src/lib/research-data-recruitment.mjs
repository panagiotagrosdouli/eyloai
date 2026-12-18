/** Parse a user-entered percentage to exact integer basis points (0–95%). */
export function parseResearchAttritionPercent(text) {
  if (typeof text !== 'string' || !/^\d{1,2}(?:\.\d{1,2})?$/.test(text.trim())) throw new Error('Enter an attrition percentage with at most two decimal places.');
  const [whole, fraction = ''] = text.trim().split('.');
  const basisPoints = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (basisPoints > 9500) throw new Error('Attrition must be between 0 and 95 percent.');
  return basisPoints;
}

/** @param {{analyzablePerGroup:number, groups:number, attritionBasisPoints:number}} options */
export function planResearchRecruitment({ analyzablePerGroup, groups, attritionBasisPoints }) {
  if (!Number.isSafeInteger(analyzablePerGroup) || analyzablePerGroup < 2 || analyzablePerGroup > 1000000) throw new Error('Unsupported analyzable sample size.');
  if (groups !== 1 && groups !== 2) throw new Error('Only one or two equal-sized groups are supported.');
  if (!Number.isSafeInteger(attritionBasisPoints) || attritionBasisPoints < 0 || attritionBasisPoints > 9500) throw new Error('Invalid attrition assumption.');
  const retainedBasisPoints = 10000 - attritionBasisPoints;
  const recruitedPerGroup = Math.ceil(analyzablePerGroup * 10000 / retainedBasisPoints);
  return {
    analyzablePerGroup, groups, attritionBasisPoints, recruitedPerGroup,
    totalRecruitment: recruitedPerGroup * groups,
    expectedRetainedPerGroup: recruitedPerGroup * retainedBasisPoints / 10000,
    assumptions: 'Equal anticipated loss across groups; inflation targets expected retention only, not a probability guarantee. Does not correct informative missingness, clustering or unequal allocation.',
  };
}

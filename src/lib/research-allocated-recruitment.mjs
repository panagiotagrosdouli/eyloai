/**
 * Inflate a planned two-group analyzable sample to an exact-ratio recruitment target.
 * Separate attrition rates are planning assumptions, not estimated missingness.
 * @param {{nA:number,nB:number,allocationA:number,allocationB:number,attritionA:number,attritionB:number}} options
 */
export function planAllocatedRecruitment({ nA, nB, allocationA, allocationB, attritionA, attritionB }) {
  if (![nA, nB].every(n => Number.isSafeInteger(n) && n >= 2 && n <= 1_000_000)) throw new Error('Unsupported analyzable group size.');
  if (![allocationA, allocationB].every(n => Number.isSafeInteger(n) && n >= 1 && n <= 20)) throw new Error('Allocation units must be integers from 1 to 20.');
  if (nA * allocationB !== nB * allocationA) throw new Error('Analyzable group sizes must match the specified allocation ratio.');
  if (![attritionA, attritionB].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 9500)) throw new Error('Attrition must be from 0 to 95 percent (integer basis points).');
  let a = allocationA, b = allocationB;
  while (b !== 0) [a, b] = [b, a % b];
  const unitsA = allocationA / a, unitsB = allocationB / a;
  const retentionA = 10000 - attritionA, retentionB = 10000 - attritionB;
  // These integer products are below Number.MAX_SAFE_INTEGER at the supported limits.
  const blocks = Math.max(Math.ceil(nA * 10000 / (unitsA * retentionA)), Math.ceil(nB * 10000 / (unitsB * retentionB)));
  const recruitedA = blocks * unitsA, recruitedB = blocks * unitsB;
  return {
    nA, nB, allocationA: unitsA, allocationB: unitsB, attritionA, attritionB,
    blocks, recruitedA, recruitedB, totalRecruitment: recruitedA + recruitedB,
    expectedRetainedA: recruitedA * retentionA / 10000,
    expectedRetainedB: recruitedB * retentionB / 10000,
    assumptions: 'Recruitment preserves the exact allocation ratio and targets at least the planned expected retained count in each group. Different attrition rates may change the retained ratio. This is not a probability guarantee or a correction for informative missingness.',
  };
}

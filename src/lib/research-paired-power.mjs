import { planResearchZPower } from './research-data-power.mjs';
import { planResearchRecruitment } from './research-data-recruitment.mjs';

const unavailable = reason => ({ available: /** @type {const} */ (false), reason });

/** Two measurements per participant, known equal marginal SD and correlation.
 * @param {{effect:number,correlation:number,alpha?:number,targetPower?:number,attritionBasisPoints?:number}} options
 */
export function planResearchPairedZPower({ effect, correlation, alpha = .05, targetPower = .8, attritionBasisPoints = 0 }) {
  if (!Number.isFinite(effect) || effect <= 0 || effect > 10) return unavailable('Use a positive marginal-standardized difference no greater than 10.');
  if (!Number.isFinite(correlation) || correlation <= -1 || correlation >= 1) return unavailable('Correlation must be strictly between -1 and 1.');
  if (!Number.isSafeInteger(attritionBasisPoints) || attritionBasisPoints < 0 || attritionBasisPoints > 9500) return unavailable('Attrition must be from 0 to 95 percent (integer basis points).');
  const differenceVarianceRatio = 2 * (1 - correlation);
  const pairedEffect = effect / Math.sqrt(differenceVarianceRatio);
  if (pairedEffect > 10) return unavailable('The derived paired effect exceeds the supported numerical domain.');
  const fit = planResearchZPower({ design: 'one-sample', effect: pairedEffect, alpha, targetPower });
  if (fit.available === false) return unavailable(fit.reason);
  const recruitment = planResearchRecruitment({ analyzablePerGroup: fit.perGroup, groups: 1, attritionBasisPoints });
  return {
    available: /** @type {const} */ (true), method: 'Prospective two-sided paired normal z-test (known difference variance)',
    marginalStandardizedEffect: effect, correlation, differenceVarianceRatio, pairedEffect, alpha, targetPower, attritionBasisPoints,
    completePairs: fit.perGroup, recruitedParticipants: recruitment.totalRecruitment, expectedCompletePairs: recruitment.expectedRetainedPerGroup,
    achievedPower: fit.achievedPower, previousPairPower: fit.previousPower, numericalMargin: fit.numericalMargin,
    assumptions: 'Two measurements per participant with known equal marginal SD and known correlation; independent normally distributed within-participant differences. Effect is the prespecified mean difference divided by the common marginal SD, not the SD of differences. Attrition means loss of a complete pair and targets expected retention only. No correction for informative missingness, estimated variance, clustering, more than two occasions, or group-by-time interactions. Not a paired t-test or a guarantee of valid research.',
  };
}

/** @param {string} text */
export function parsePairedCorrelationScenarios(text) {
  if (typeof text !== 'string' || text.length > 500) throw new Error('Invalid correlation scenario input.');
  const values = text.trim().split(/\r?\n/).map(line => {
    const token = line.trim();
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(token)) throw new Error('Enter one numeric correlation per line.');
    const value = Number(token);
    if (value === 0 && /[1-9]/.test(token.split(/[eE]/)[0])) throw new Error('Correlation underflows the supported precision.');
    return value;
  });
  if (values.length < 2 || values.length > 10 || new Set(values).size !== values.length || values.some(value => !Number.isFinite(value) || value <= -1 || value >= 1)) throw new Error('Enter 2–10 distinct correlations strictly between -1 and 1.');
  return values;
}

/** @param {{correlationText:string,effect:number,alpha:number,targetPower:number,attritionBasisPoints:number}} options */
export function planPairedCorrelationSensitivity({ correlationText, ...settings }) {
  return parsePairedCorrelationScenarios(correlationText).map(correlation => ({ correlation, ...planResearchPairedZPower({ ...settings, correlation }) }));
}

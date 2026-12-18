import { planResearchZPower } from './research-data-power.mjs';
import { planResearchRecruitment } from './research-data-recruitment.mjs';

/** Parse 2–10 distinct researcher-specified positive standardized effects. */
export function parseResearchSensitivityEffects(text) {
  if (typeof text !== 'string' || text.length > 500) throw new Error('Invalid sensitivity input.');
  const values = text.trim().split(/\r?\n/).map(line => {
    const value = line.trim();
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)) throw new Error('Enter one numeric effect per line.');
    return Number(value);
  });
  validateEffects(values);
  return values;
}

function validateEffects(effects) {
  if (!Array.isArray(effects) || effects.length < 2 || effects.length > 10 || Array.from(effects).some(value => !Number.isFinite(value) || value <= 0 || value > 10) || new Set(effects).size !== effects.length) throw new Error('Enter 2–10 distinct positive standardized effects no greater than 10.');
}

/** @param {{effects:number[], design:string, alpha:number, targetPower:number, attritionBasisPoints:number}} settings */
export function planResearchPowerSensitivity({ effects, design, alpha, targetPower, attritionBasisPoints }) {
  validateEffects(effects);
  if (!['one-sample', 'two-independent'].includes(design) || !Number.isFinite(alpha) || alpha < .001 || alpha > .2 || !Number.isFinite(targetPower) || targetPower < .5 || targetPower > .999) throw new Error('Invalid shared power assumptions.');
  if (!Number.isSafeInteger(attritionBasisPoints) || attritionBasisPoints < 0 || attritionBasisPoints > 9500) throw new Error('Invalid attrition assumption.');
  return {
    design, alpha, targetPower, attritionBasisPoints,
    assumptions: 'Researcher-entered alternative effects; all other assumptions held fixed. Known-variance two-sided z-test. Recruitment targets expected retention, not a probability guarantee. No effect size is estimated or recommended.',
    rows: effects.map(effect => {
      const power = planResearchZPower({ design, effect, alpha, targetPower });
      if (!power.available) return { effect, available: /** @type {const} */ (false), reason: power.reason };
      const recruitment = planResearchRecruitment({ analyzablePerGroup: power.perGroup, groups: power.groups, attritionBasisPoints });
      return { effect, available: /** @type {const} */ (true), analyzablePerGroup: power.perGroup, totalAnalyzable: power.total, achievedPower: power.achievedPower, recruitedPerGroup: recruitment.recruitedPerGroup, totalRecruitment: recruitment.totalRecruitment };
    }),
  };
}

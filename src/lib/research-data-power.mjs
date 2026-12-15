const MAX_N = 1_000_000;
const MIN_N = 2;
const unavailable = reason => ({ available: /** @type {const} */ (false), reason });

// Integrate the standard normal density using its convergent positive series.
// Beyond eight SDs the omitted tail is below 7e-16.
function normalCdf(x) {
  if (x >= 8) return 1;
  if (x <= -8) return 0;
  const a = Math.abs(x);
  let term = a, sum = a;
  for (let i = 1; i <= 256; i++) {
    term *= a * a / (2 * i + 1);
    sum += term;
    if (term <= Number.EPSILON * sum) break;
  }
  const area = Math.exp(-a * a / 2) / Math.sqrt(2 * Math.PI) * sum;
  return Math.max(0, Math.min(1, x < 0 ? 0.5 - area : 0.5 + area));
}

/** Prospective two-sided z-test power, assuming a known population SD. */
export function planResearchZPower({ design = 'two-independent', effect = 0.5, alpha = 0.05, targetPower = 0.8 } = {}) {
  if (!['one-sample', 'two-independent'].includes(design)) return unavailable('Choose a supported design.');
  if (!Number.isFinite(effect) || !(effect > 0) || effect > 10) return unavailable('Use a positive standardized effect no greater than 10.');
  if (!Number.isFinite(alpha) || alpha < 0.001 || alpha > 0.2) return unavailable('Alpha must be between 0.001 and 0.2.');
  if (!Number.isFinite(targetPower) || targetPower < 0.5 || targetPower > 0.999) return unavailable('Target power must be between 0.5 and 0.999.');
  let lo = 0, hi = 8;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (normalCdf(mid) < 1 - alpha / 2) lo = mid;
    else hi = mid;
  }
  const critical = (lo + hi) / 2;
  const groups = design === 'two-independent' ? 2 : 1;
  const powerAt = n => {
    const delta = effect * Math.sqrt(n / groups);
    return Math.min(1, normalCdf(delta - critical) + normalCdf(-delta - critical));
  };
  // Require a tiny positive numerical margin at the decision boundary.
  const meets = n => powerAt(n) >= targetPower + 1e-12;
  if (!meets(MAX_N)) return unavailable('Required sample exceeds the supported limit of one million per group.');
  let low = MIN_N, high = MAX_N;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (meets(mid)) high = mid;
    else low = mid + 1;
  }
  return {
    available: /** @type {const} */ (true), method: 'Prospective two-sided normal z-test (known population SD)',
    design, standardizedEffect: effect, alpha, targetPower, groups, perGroup: low, total: low * groups,
    achievedPower: powerAt(low), previousPower: low > MIN_N ? powerAt(low - 1) : null,
    minimumPerGroup: MIN_N, numericalMargin: 1e-12,
    assumptions: 'Independent normal observations with known common population SD; equal allocation for two independent groups. Standardized effect is a prespecified meaningful difference divided by population SD. Two-sided rejection. No allowance for dropout, clustering, multiple testing, estimated variance, or nonnormal small samples. This is not a t-test sample size or a post-hoc power calculation.',
  };
}

/**
 * Prospective two-sided z-test for independent groups with a known common SD.
 * Allocation is an exact integer ratio, not a rounded target proportion.
 * @param {{effect?:number, alpha?:number, targetPower?:number, allocationA?:number, allocationB?:number}} [options]
 */
export function planResearchAllocatedZPower({ effect = 0.5, alpha = 0.05, targetPower = 0.8, allocationA = 1, allocationB = 1 } = {}) {
  if (![allocationA, allocationB].every(value => Number.isSafeInteger(value) && value >= 1 && value <= 20)) return unavailable('Allocation units must be integers between 1 and 20.');
  if (!Number.isFinite(effect) || effect <= 0 || effect > 10) return unavailable('Use a positive standardized effect no greater than 10.');
  if (!Number.isFinite(alpha) || alpha < 0.001 || alpha > 0.2) return unavailable('Alpha must be between 0.001 and 0.2.');
  if (!Number.isFinite(targetPower) || targetPower < 0.5 || targetPower > 0.999) return unavailable('Target power must be between 0.5 and 0.999.');
  let a = allocationA, b = allocationB;
  while (b !== 0) [a, b] = [b, a % b];
  const unitsA = allocationA / a, unitsB = allocationB / a;
  const minBlocks = Math.max(Math.ceil(MIN_N / unitsA), Math.ceil(MIN_N / unitsB));
  const maxBlocks = Math.floor(MAX_N / Math.max(unitsA, unitsB));
  let lo = 0, hi = 8;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (normalCdf(mid) < 1 - alpha / 2) lo = mid;
    else hi = mid;
  }
  const critical = (lo + hi) / 2;
  const powerAt = blocks => {
    const delta = effect / Math.sqrt(1 / (unitsA * blocks) + 1 / (unitsB * blocks));
    return Math.min(1, normalCdf(delta - critical) + normalCdf(-delta - critical));
  };
  const meets = blocks => powerAt(blocks) >= targetPower + 1e-12;
  if (!meets(maxBlocks)) return unavailable('Required sample exceeds the supported limit of one million per group.');
  let low = minBlocks, high = maxBlocks;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (meets(mid)) high = mid;
    else low = mid + 1;
  }
  const nA = unitsA * low, nB = unitsB * low;
  return {
    available: /** @type {const} */ (true), method: 'Prospective two-sided normal z-test (known common population SD; exact allocation ratio)',
    standardizedEffect: effect, alpha, targetPower, allocationA: unitsA, allocationB: unitsB, blocks: low, nA, nB, total: nA + nB,
    achievedPower: powerAt(low), previousBlockPower: low > minBlocks ? powerAt(low - 1) : null,
    minimumBlocks: minBlocks, numericalMargin: 1e-12,
    assumptions: 'Independent normal observations with known common population SD. The prespecified meaningful difference is standardized by that SD. The exact reduced allocation ratio is maintained; each group has at least two observations. Previous-block power removes one complete allocation block, not one participant. No dropout, clustering, multiple testing, estimated variance, or nonnormal small-sample adjustment. Not a t-test or post-hoc power calculation.',
  };
}

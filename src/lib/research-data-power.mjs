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

// Paule–Mandel solves the generalized inverse-variance Q(tau²) = k - 1,
// constrained to nonnegative between-study variance. All calculations local.
export function fitPauleMandel(studies) {
  if (!Array.isArray(studies) || studies.length < 2 || studies.length > 10000
    || studies.some(s => !s || !Number.isFinite(s.effect) || !Number.isFinite(s.se) || !(s.se > 0))) return null;
  let minSe = Infinity, minEffect = Infinity, maxEffect = -Infinity;
  for (const { effect, se } of studies) {
    minSe = Math.min(minSe, se);
    minEffect = Math.min(minEffect, effect);
    maxEffect = Math.max(maxEffect, effect);
  }
  const df = studies.length - 1;
  const fitAt = tau => {
    const scale = Math.hypot(minSe, tau);
    let sum = 0, mean = 0;
    for (const { effect, se } of studies) {
      const w = (scale / Math.hypot(se, tau)) ** 2;
      if (!(w > 0) || !Number.isFinite(w)) return null;
      sum += w;
      mean += (effect - mean) * (w / sum);
    }
    const standardError = scale / Math.sqrt(sum);
    let residualQ = 0;
    for (const { effect, se } of studies) residualQ += ((effect - mean) / Math.hypot(se, tau)) ** 2;
    if (![mean, standardError, residualQ].every(Number.isFinite) || !(standardError > 0)) return null;
    return { effect: mean, standardError, residualQ };
  };
  const zero = fitAt(0);
  if (!zero) return null;
  if (zero.residualQ <= df) return { ...zero, tauSquared: 0 };
  // At tau >= 2 * observed range, each standardized residual is at most 1/2.
  // Therefore Q <= k/4 < k-1. Reject unrepresentable ranges rather than extrapolate.
  let low = 0, high = 2 * (maxEffect - minEffect);
  if (!(high > 0) || !Number.isFinite(high)) return null;
  const upper = fitAt(high);
  if (!upper || upper.residualQ > df) return null;
  const tolerance = 1e-10 * df;
  for (let i = 0; i < 160; i++) {
    const mid = low + (high - low) / 2;
    if (!(mid > low && mid < high)) break;
    const fit = fitAt(mid);
    if (!fit) return null;
    if (Math.abs(fit.residualQ - df) <= tolerance) {
      const tauSquared = mid ** 2;
      if (!(tauSquared > 0) || !Number.isFinite(tauSquared)) return null;
      return { ...fit, tauSquared };
    }
    if (fit.residualQ > df) low = mid;
    else high = mid;
  }
  return null; // No unconverged estimate is returned.
}

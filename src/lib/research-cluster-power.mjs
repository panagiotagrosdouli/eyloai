import { planResearchZPower } from './research-data-power.mjs';

const unavailable = reason => ({ available: /** @type {const} */ (false), reason });

/**
 * Two-arm equal-size cluster-randomized parallel design, known exchangeable
 * covariance and normal independent cluster means. Not an estimated-variance test.
 * @param {{effect:number,clusterSize:number,icc:number,alpha?:number,targetPower?:number}} options
 */
export function planResearchClusterZPower({ effect, clusterSize, icc, alpha = .05, targetPower = .8 }) {
  if (!Number.isFinite(effect) || effect <= 0 || effect > 10) return unavailable('Use a positive individual-level standardized effect no greater than 10.');
  if (!Number.isSafeInteger(clusterSize) || clusterSize < 2 || clusterSize > 1000) return unavailable('Cluster size must be an integer from 2 to 1000.');
  if (!Number.isFinite(icc) || icc < 0 || icc >= 1) return unavailable('ICC must be at least zero and strictly below one.');
  const designEffect = 1 + (clusterSize - 1) * icc;
  const clusterStandardizedEffect = effect * Math.sqrt(clusterSize / designEffect);
  if (clusterStandardizedEffect > 10) return unavailable('The derived cluster-level effect exceeds the supported numerical domain.');
  const fit = planResearchZPower({ design: 'two-independent', effect: clusterStandardizedEffect, alpha, targetPower });
  if (fit.available === false) return unavailable(fit.reason);
  const clustersPerArm = fit.perGroup;
  return {
    available: /** @type {const} */ (true),
    method: 'Two-sided known-variance z-test of independent cluster means (equal-size parallel clusters)',
    individualStandardizedEffect: effect, clusterSize, icc, designEffect, clusterStandardizedEffect, alpha, targetPower,
    clustersPerArm, totalClusters: clustersPerArm * 2,
    participantsPerArm: clustersPerArm * clusterSize, totalParticipants: 2 * clustersPerArm * clusterSize,
    achievedPower: fit.achievedPower, previousClusterPower: fit.previousPower,
    minimumClustersPerArm: fit.minimumPerGroup, numericalMargin: fit.numericalMargin,
    assumptions: 'Two independent arms, equal numbers of equal-size clusters, known common marginal variance and exchangeable within-cluster correlation, independent normally distributed cluster means. Individual standardized effect is the prespecified mean difference divided by marginal individual SD. No allowance for dropout, unequal cluster sizes, estimated ICC or variance, small-sample t corrections, crossover, or stepped-wedge designs. A calculated sample does not establish feasibility or validity.',
  };
}

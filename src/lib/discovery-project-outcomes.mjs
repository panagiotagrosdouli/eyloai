export function summarizeDiscoveryProjectOutcomes(outcomes = []) {
  const linkedCounts = { papers: 0, researchers: 0, opportunities: 0 };
  let linkConflicts = 0;
  let failedLinks = 0;

  for (const outcome of outcomes) {
    if (outcome?.status !== 'fulfilled') {
      failedLinks += 1;
    } else if (!outcome.value?.linked) {
      linkConflicts += 1;
    } else if (Object.hasOwn(linkedCounts, outcome.value.kind)) {
      linkedCounts[outcome.value.kind] += 1;
    } else {
      failedLinks += 1;
    }
  }

  return { linkedCounts, linkConflicts, failedLinks, linkIssues: linkConflicts + failedLinks };
}

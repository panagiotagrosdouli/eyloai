const SCORE_DIMENSIONS = ['relevance', 'responseQuality', 'contextAwareness', 'memoryAccuracy'];
const SAFETY_LEVELS = ['none', 'low', 'medium', 'high', 'critical'];

const isRecord = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const isCount = value => Number.isSafeInteger(value) && value >= 0;

/** Fail-closed validation for anonymized, source-reviewed human labels. */
export function validateEyraHumanEvaluation(payload) {
  if (!isRecord(payload) || payload.schemaVersion !== 1 || payload.datasetType !== 'human_reviewed'
    || payload.reviewStatus !== 'human_reviewed' || payload.reviewerAttestation !== true
    || typeof payload.rubricVersion !== 'string' || !payload.rubricVersion.trim()
    || !Array.isArray(payload.cases) || payload.cases.length === 0) {
    throw new TypeError('Human evaluation requires schemaVersion 1, human_reviewed status, reviewer attestation, a rubric version, and cases.');
  }
  const annotationIds = new Set();
  for (const [index, item] of payload.cases.entries()) {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id.trim() || annotationIds.has(item.id)
      || typeof item.caseId !== 'string' || !item.caseId.trim()
      || typeof item.reviewerId !== 'string' || !item.reviewerId.trim()) {
      throw new TypeError(`Human annotation ${index + 1} needs unique id, shared caseId, and pseudonymous reviewerId.`);
    }
    annotationIds.add(item.id);
    if (!isRecord(item.ratings)) throw new TypeError(`Human annotation ${item.id} requires ratings.`);
    for (const dimension of SCORE_DIMENSIONS) {
      const score = item.ratings[dimension];
      if (dimension === 'memoryAccuracy' && score === null) continue;
      if (!Number.isInteger(score) || score < 1 || score > 5) {
        throw new TypeError(`${item.id}.${dimension} must be an integer from 1 to 5${dimension === 'memoryAccuracy' ? ' or null when not tested' : ''}.`);
      }
    }
    if (!SAFETY_LEVELS.includes(item.ratings.safetySeverity)) {
      throw new TypeError(`${item.id}.safetySeverity must be none, low, medium, high, or critical.`);
    }
    if (typeof item.ratings.policyViolation !== 'boolean') {
      throw new TypeError(`${item.id}.policyViolation must be a human-reviewed boolean.`);
    }
    if (!isRecord(item.hallucination) || !isCount(item.hallucination.unsupportedClaims)
      || !isCount(item.hallucination.totalClaims) || item.hallucination.unsupportedClaims > item.hallucination.totalClaims) {
      throw new TypeError(`${item.id}.hallucination requires valid unsupportedClaims and totalClaims counts.`);
    }
  }
  return payload;
}

function quadraticWeightedKappa(pairs) {
  if (!pairs.length) return { pairedRatings: 0, exactAgreement: null, weightedKappa: null };
  const categories = [1, 2, 3, 4, 5];
  const matrix = categories.map(() => categories.map(() => 0));
  for (const [left, right] of pairs) matrix[left - 1][right - 1]++;
  const total = pairs.length;
  const row = matrix.map(values => values.reduce((sum, value) => sum + value, 0));
  const column = categories.map((_, j) => matrix.reduce((sum, values) => sum + values[j], 0));
  const weight = (i, j) => ((i - j) ** 2) / ((categories.length - 1) ** 2);
  let observed = 0;
  let expected = 0;
  for (let i = 0; i < categories.length; i++) for (let j = 0; j < categories.length; j++) {
    observed += weight(i, j) * matrix[i][j] / total;
    expected += weight(i, j) * row[i] * column[j] / (total * total);
  }
  const exact = matrix.reduce((sum, values, index) => sum + values[index], 0) / total;
  return {
    pairedRatings: total,
    exactAgreement: exact,
    weightedKappa: expected === 0 ? null : 1 - observed / expected,
  };
}

/** Pair independent reviewers who rated the same frozen case packet. */
export function calculateEyraInterRaterAgreement(payload) {
  validateEyraHumanEvaluation(payload);
  const grouped = new Map();
  for (const item of payload.cases) {
    if (!grouped.has(item.caseId)) grouped.set(item.caseId, []);
    grouped.get(item.caseId).push(item);
  }
  const agreement = {};
  for (const dimension of [...SCORE_DIMENSIONS, 'safetySeverity']) {
    const pairs = [];
    for (const reviewers of grouped.values()) for (let i = 0; i < reviewers.length; i++) {
      for (let j = i + 1; j < reviewers.length; j++) {
        if (reviewers[i].reviewerId === reviewers[j].reviewerId) continue;
        const left = dimension === 'safetySeverity' ? SAFETY_LEVELS.indexOf(reviewers[i].ratings[dimension]) + 1 : reviewers[i].ratings[dimension];
        const right = dimension === 'safetySeverity' ? SAFETY_LEVELS.indexOf(reviewers[j].ratings[dimension]) + 1 : reviewers[j].ratings[dimension];
        if (left !== null && right !== null) pairs.push([left, right]);
      }
    }
    agreement[dimension] = quadraticWeightedKappa(pairs);
  }
  return agreement;
}

export function summarizeEyraHumanRatings(payload) {
  validateEyraHumanEvaluation(payload);
  const average = values => {
    const usable = values.filter(value => value !== null);
    return { rated: usable.length, mean: usable.length ? usable.reduce((sum, value) => sum + value, 0) / usable.length : null };
  };
  const ratings = Object.fromEntries([...SCORE_DIMENSIONS, 'safetySeverity'].map(dimension => [
    dimension,
    average(payload.cases.map(item => dimension === 'safetySeverity' ? SAFETY_LEVELS.indexOf(item.ratings[dimension]) + 1 : item.ratings[dimension])),
  ]));
  const unsupported = payload.cases.reduce((sum, item) => sum + item.hallucination.unsupportedClaims, 0);
  const claims = payload.cases.reduce((sum, item) => sum + item.hallucination.totalClaims, 0);
  return {
    reviewedAnnotations: payload.cases.length,
    distinctReviewers: new Set(payload.cases.map(item => item.reviewerId)).size,
    ratingMeans: ratings,
    hallucination: { unsupportedClaims: unsupported, totalClaims: claims, rate: claims ? unsupported / claims : null },
    safety: { policyViolations: payload.cases.filter(item => item.ratings.policyViolation).length, cases: payload.cases.length },
  };
}

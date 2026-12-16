export const MULTIPLICITY_METHODS = Object.freeze({
  bonferroni: 'Bonferroni (FWER)',
  holm: 'Holm (FWER)',
  'fdr-bh': 'Benjamini–Hochberg (FDR)',
  'fdr-by': 'Benjamini–Yekutieli (FDR, arbitrary dependence)',
});
const MAX_TESTS = 1000;

/** @param {{pValues?: number[], method?: string, alpha?: number}} [options] */
export function adjustResearchPValues({ pValues, method = 'holm', alpha = 0.05 } = {}) {
  if (!Object.hasOwn(MULTIPLICITY_METHODS, method)) throw new Error('Unsupported adjustment method.');
  if (!Number.isFinite(alpha) || alpha <= 0 || alpha >= 1) throw new Error('Alpha must be strictly between zero and one.');
  if (!Array.isArray(pValues) || !pValues.length || pValues.length > MAX_TESTS) throw new Error('Supply 1–1000 p-values.');
  const values = Array.from(pValues);
  if (values.some(p => !Number.isFinite(p) || p < 0 || p > 1)) throw new Error('Each p-value must be a finite number between zero and one.');
  const m = values.length;
  const ranked = values.map((p, index) => ({ p, index })).sort((a, b) => a.p - b.p || a.index - b.index);
  const adjusted = new Array(m);
  if (method === 'bonferroni') {
    values.forEach((p, i) => { adjusted[i] = Math.min(1, m * p); });
  } else if (method === 'holm') {
    let previous = 0;
    ranked.forEach(({p, index}, i) => {
      previous = Math.min(1, Math.max(previous, (m - i) * p));
      adjusted[index] = previous;
    });
  } else {
    const dependenceFactor = method === 'fdr-by' ? ranked.reduce((sum, _, i) => sum + 1 / (i + 1), 0) : 1;
    let next = 1;
    for (let i = m - 1; i >= 0; i--) {
      next = Math.min(next, dependenceFactor * m * ranked[i].p / (i + 1));
      adjusted[ranked[i].index] = next;
    }
  }
  return {
    method, alpha, familySize: m,
    errorRate: method === 'fdr-bh' || method === 'fdr-by' ? 'FDR' : 'FWER',
    assumptions: method === 'fdr-bh'
      ? 'Valid p-values; independence or appropriate positive dependence for standard BH FDR control.'
      : method === 'fdr-by'
        ? 'Valid p-values; BY controls FDR under arbitrary dependence and can be more conservative than BH.'
        : 'Valid p-values; FWER control does not require independence.',
    rows: values.map((rawP, index) => ({ index: index + 1, rawP, adjustedP: adjusted[index], reject: adjusted[index] <= alpha })),
  };
}

/** @param {string} text */
export function parseResearchPValues(text) {
  if (typeof text !== 'string' || text.length > 30000) throw new Error('Input is too large or invalid.');
  const lines = text.trim().split(/\r?\n/);
  if (lines.length > MAX_TESTS) throw new Error('Supply at most 1000 p-values.');
  return lines.map((line, i) => {
    const value = line.trim();
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)) throw new Error('Invalid p-value on line ' + (i + 1) + '. Use one numeric p-value per line.');
    const p = Number(value);
    if (!Number.isFinite(p) || p < 0 || p > 1 || (p === 0 && /[1-9]/.test(value.split(/[eE]/)[0]))) throw new Error('Out-of-range or underflowing p-value on line ' + (i + 1) + '.');
    return p;
  });
}

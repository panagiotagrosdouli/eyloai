"""Offline cross-check. Run from repository root with Python, SciPy and Node."""
import json
import math
import random
import subprocess

import scipy
from scipy import stats

rng = random.Random(20261214)
cases = []
for i in range(64):
    x = rng.sample(range(-100, 101), 12 + i)
    y = [round(0.23 * v + rng.gauss(0, 40), 5) for v in x]
    cases.append(list(zip(x, y)))

# Pass numbers as JSON on stdin. The Node program is constant.
program = """
import { readFileSync } from 'node:fs';
import { researchLinearRegression } from './src/lib/research-data-regression.mjs';
import { independentResearchTTest, researchOneWayAnova } from './src/lib/research-data.mjs';
const cases = JSON.parse(readFileSync(0, 'utf8'));
console.log(JSON.stringify(cases.map(rows => {
  const d = { headers: ['x','y','g'], rows: rows.map(([x,y],i) => [String(x),String(y),String(i%3)]) };
  const opts = { minimumCellSize: 1 };
  const fit = researchLinearRegression(d,'y',['x'],opts);
  const a = researchOneWayAnova(d,'y','g',opts);
  const t = independentResearchTTest({...d,rows:d.rows.filter(r=>r[2]!=='2')},'y','g',{...opts,method:'welch'});
  if (![fit,a,t].every(r=>r.available)) throw new Error('Analysis unavailable');
  const slope = fit.coefficients[1];
  return [slope.estimate,fit.coefficients[0].estimate,slope.standardError,slope.pValue,
          a.statistic,a.pValue,t.statistic,t.df,t.pValue];
})));
"""
observed = json.loads(subprocess.check_output(
    ["node", "--input-type=module", "-e", program], input=json.dumps(cases), text=True))
errors = []
for i, (rows, actual) in enumerate(zip(cases, observed, strict=True)):
    x, y = zip(*rows)
    fit = stats.linregress(x, y)
    a = stats.f_oneway(y[::3], y[1::3], y[2::3])
    t = stats.ttest_ind(y[::3], y[1::3], equal_var=False)
    reference = [fit.slope, fit.intercept, fit.stderr, fit.pvalue, a.statistic,
                 a.pvalue, t.statistic, t.df, t.pvalue]
    for j, (value, expected) in enumerate(zip(actual, reference, strict=True)):
        if not math.isclose(value, expected, rel_tol=1e-9, abs_tol=1e-11):
            raise ValueError(f"Case {i}, statistic {j}: {value} vs {expected}")
        errors.append(abs(value - expected))
print(f"SciPy {scipy.__version__}, {len(errors)} comparisons, max absolute error {max(errors):.3g}")

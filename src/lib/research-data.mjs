import betaInc from '@stdlib/math-base-special-betainc';
import gammaInc from '@stdlib/math-base-special-gammainc';
import studentTQuantile from '@stdlib/stats-base-dists-t-quantile';
import studentTCdf from '@stdlib/stats-base-dists-t-cdf';

export const DATA_LAB_LIMITS = Object.freeze({
  bytes: 5 * 1024 * 1024,
  rows: 10_000,
  columns: 50,
  fieldCharacters: 20_000,
});

export const DATA_LAB_DISCLOSURE_THRESHOLDS = Object.freeze([1, 3, 5, 10]);
export const DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE = 5;
export const DATA_LAB_CONFIDENCE_LEVELS = Object.freeze([0.90, 0.95, 0.99]);
const DATA_LAB_SCATTER_LIMIT = 500;

function parseRows(text, limits) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let quoteClosed = false;
  let recordHasQuotes = false;

  function appendCharacter(character) {
    // Headers have their own length limit after trimming. Bound raw fields
    // during parsing to avoid retaining oversized data cells.
    if (rows.length > 0 && field.length + character.length > limits.fieldCharacters) {
      throw new Error(`A cell in row ${rows.length + 1} is too long.`);
    }
    field += character;
  }

  function appendField() {
    if (row.length >= limits.columns) {
      if (rows.length === 0) throw new Error('The CSV exceeds the 50-column limit.');
      throw new Error(`Row ${rows.length + 1} has a different number of columns.`);
    }
    row.push(field);
  }

  function appendRecord() {
    if (!(row.length > 1 || row.some(cell => cell !== '') || recordHasQuotes)) return;
    if (rows.length >= limits.rows + 1) throw new Error('The CSV exceeds the 10,000 data-row limit.');
    rows.push(row);
  }

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        appendCharacter('"');
        index += 1;
      } else if (character === '"') {
        quoted = false;
        quoteClosed = true;
      } else {
        appendCharacter(character);
      }
      continue;
    }

    if (quoteClosed && character !== ',' && character !== '\n' && character !== '\r') {
      throw new Error('Unexpected text after a quoted CSV field.');
    }
    if (character === '"') {
      if (field.length) throw new Error('A quoted field must start at the beginning of a CSV cell.');
      quoted = true;
      recordHasQuotes = true;
    } else if (character === ',') {
      appendField();
      field = '';
      quoteClosed = false;
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      appendField();
      field = '';
      quoteClosed = false;
      appendRecord();
      row = [];
      recordHasQuotes = false;
    } else {
      appendCharacter(character);
    }
  }

  if (quoted) throw new Error('A quoted CSV field is not closed.');
  appendField();
  appendRecord();
  return rows;
}

/** Parse a bounded comma-separated file with one header row.
 * @param {string} input
 * @param {{bytes:number,rows:number,columns:number,fieldCharacters:number}} [limits]
 */
export function parseResearchCsv(input, limits = DATA_LAB_LIMITS) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('Choose a non-empty CSV file.');
  if (new TextEncoder().encode(input).byteLength > limits.bytes) throw new Error('The CSV exceeds the 5 MB limit.');

  const rows = parseRows(input.replace(/^\uFEFF/, ''), limits);
  if (rows.length < 2) throw new Error('The CSV needs a header row and at least one data row.');
  if (rows.length - 1 > limits.rows) throw new Error('The CSV exceeds the 10,000 data-row limit.');

  const headers = rows[0].map((header, index) => header.trim() || `Column ${index + 1}`);
  if (headers.length > limits.columns) throw new Error('The CSV exceeds the 50-column limit.');
  if (headers.some((header) => header.length > 200)) throw new Error('A column name is too long.');
  const normalizedHeaders = headers.map((header) => header.toLowerCase());
  if (new Set(normalizedHeaders).size !== headers.length) throw new Error('Column names must be unique.');

  const data = rows.slice(1).map((cells, rowIndex) => {
    if (cells.length !== headers.length) throw new Error(`Row ${rowIndex + 2} has a different number of columns.`);
    if (cells.some((cell) => cell.length > limits.fieldCharacters)) throw new Error(`A cell in row ${rowIndex + 2} is too long.`);
    return cells;
  });

  return { headers, rows: data };
}

function numericCell(value) {
  const normalized = String(value ?? '').trim();
  if (!normalized || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) return { value: null, outsideRange: false };
  const number = Number(normalized);
  const outsideRange = !Number.isFinite(number)
    || (number === 0 && /[1-9]/.test(normalized.split(/[eE]/)[0]));
  return { value: outsideRange ? null : number, outsideRange };
}

function numericValue(value) {
  return numericCell(value).value;
}

function median(sortedValues) {
  const middle = Math.floor(sortedValues.length / 2);
  return sortedValues.length % 2
    ? sortedValues[middle]
    : midpoint(sortedValues[middle - 1], sortedValues[middle]);
}

// Linear interpolation (Hyndman–Fan type 7), with overflow-safe endpoints.
function quantile(sorted, probability) {
  const position = (sorted.length - 1) * probability;
  const lower = Math.floor(position);
  const fraction = position - lower;
  const first = sorted[lower];
  if (fraction === 0) return first;
  const second = sorted[lower + 1];
  return (first < 0) !== (second < 0)
    ? first * (1 - fraction) + second * fraction
    : first + (second - first) * fraction;
}

function midpoint(first, second) {
  if ((first < 0) !== (second < 0)) return (first + second) / 2;
  return first + ((second - first) / 2);
}

function numericMoments(values) {
  if (!values.length) return { mean: null, sampleStandardDeviation: null };
  let minimum = Infinity;
  let maximum = -Infinity;
  for (const value of values) {
    minimum = Math.min(minimum, value);
    maximum = Math.max(maximum, value);
  }
  const absoluteScale = Math.max(Math.abs(minimum), Math.abs(maximum)) || 1;
  const span = maximum - minimum;
  // With a narrow span, subtract an observed endpoint before division so that
  // a large common offset does not consume precision needed for variation.
  const narrowSpan = span / absoluteScale <= 1 / 16;
  const origin = narrowSpan ? (minimum < 0 ? maximum : minimum) : 0;
  const scale = narrowSpan ? span || 1 : absoluteScale;
  let meanScaled = 0;
  let sumSquares = 0;
  values.forEach((value, index) => {
    const scaled = (value - origin) / scale;
    const delta = scaled - meanScaled;
    meanScaled += delta / (index + 1);
    sumSquares += delta * (scaled - meanScaled);
  });
  const mean = Math.max(minimum, Math.min(maximum, origin + meanScaled * scale));
  const scaledDeviation = values.length > 1 ? Math.sqrt(Math.max(0, sumSquares / (values.length - 1))) : null;
  const sampleStandardDeviation = scaledDeviation === null ? null : scaledDeviation * scale;
  return {
    mean: Number.isFinite(mean) ? mean : null,
    sampleStandardDeviation: Number.isFinite(sampleStandardDeviation) ? sampleStandardDeviation : null,
  };
}

/** Adjusted Fisher–Pearson sample skewness and unbiased Fisher excess kurtosis. */
function numericShapeStatistics(values) {
  const count = values.length;
  const result = { skewness: null, excessKurtosis: null };
  if (count < 3) return result;
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const position = positionWithinRange(minimum, maximum);
  const normalized = values.map(position);
  const center = normalized.reduce((sum, value) => sum + value, 0) / count;
  let second = 0;
  let third = 0;
  let fourth = 0;
  for (const value of normalized) {
    const delta = value - center;
    const square = delta * delta;
    second += square;
    third += square * delta;
    fourth += square * square;
  }
  if (!second) return result;
  const populationSecond = second / count;
  if (count >= 3) {
    const populationThird = third / count;
    const rawSkewness = populationThird / populationSecond ** 1.5;
    const correctedSkewness = Math.sqrt(count * (count - 1)) / (count - 2) * rawSkewness;
    result.skewness = Number.isFinite(correctedSkewness) ? correctedSkewness : null;
  }
  if (count >= 4) {
    const populationFourth = fourth / count;
    const rawExcessKurtosis = populationFourth / (populationSecond * populationSecond) - 3;
    const correctedExcessKurtosis = (count - 1) / ((count - 2) * (count - 3))
      * ((count + 1) * rawExcessKurtosis + 6);
    result.excessKurtosis = Number.isFinite(correctedExcessKurtosis) ? correctedExcessKurtosis : null;
  }
  return result;
}

function positionWithinRange(minimum, maximum) {
  const span = maximum - minimum;
  if (span === 0) return () => 0;
  if (Number.isFinite(span)) return value => (value - minimum) / span;
  // For a span wider than a finite number, scale first to prevent overflow.
  const scale = Math.max(Math.abs(minimum), Math.abs(maximum));
  const low = minimum / scale;
  const scaledSpan = maximum / scale - low;
  return value => (value / scale - low) / scaledSpan;
}

function disclosureThreshold(value = 1) {
  const threshold = Number(value);
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > DATA_LAB_LIMITS.rows) {
    throw new Error('The minimum cell size must be a whole number from 1 to 10,000.');
  }
  return threshold;
}

function meanConfidenceInterval(mean, sampleStandardDeviation, count, confidenceLevel) {
  if (!DATA_LAB_CONFIDENCE_LEVELS.includes(confidenceLevel)) {
    throw new Error('Choose a supported confidence level: 90%, 95%, or 99%.');
  }
  if (count < 2) return { available: false, level: confidenceLevel, reason: 'At least two numeric observations are needed.' };
  if (!Number.isFinite(mean) || !Number.isFinite(sampleStandardDeviation)) {
    return { available: false, level: confidenceLevel, reason: 'The mean or variation is outside the representable numeric range.' };
  }
  if (sampleStandardDeviation === 0) {
    return { available: false, level: confidenceLevel, reason: 'A mean interval cannot be estimated from a constant column.' };
  }
  const degreesOfFreedom = count - 1;
  const criticalValue = studentTQuantile(1 - ((1 - confidenceLevel) / 2), degreesOfFreedom);
  const standardError = sampleStandardDeviation / Math.sqrt(count);
  const margin = criticalValue * standardError;
  const lower = mean - margin;
  const upper = mean + margin;
  if (![criticalValue, standardError, lower, upper].every(Number.isFinite)) {
    return { available: false, level: confidenceLevel, reason: 'The interval is outside the representable numeric range.' };
  }
  return {
    available: true,
    level: confidenceLevel,
    lower,
    upper,
    standardError,
    degreesOfFreedom,
    method: "Two-sided Student's t interval",
  };
}

/** One-sample, two-sided Student's t test against a specified population mean. */
export function oneSampleTTest(dataset, column, nullMean, options = {}) {
  const minimumCellSize = disclosureThreshold(options.minimumCellSize ?? DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE);
  const confidenceLevel = options.confidenceLevel ?? 0.95;
  if (!DATA_LAB_CONFIDENCE_LEVELS.includes(confidenceLevel)) {
    throw new Error('Choose a supported confidence level: 90%, 95%, or 99%.');
  }
  const headers = Array.isArray(dataset?.headers) ? dataset.headers : [];
  const rows = Array.isArray(dataset?.rows) ? dataset.rows : [];
  const columnIndex = headers.indexOf(column);
  if (!column || columnIndex < 0) return { available: false, reason: 'Choose an existing numeric column.' };
  const summary = summarizeResearchData(dataset, { minimumCellSize: 1 }).find((item) => item.column === column);
  if (summary?.type !== 'numeric') return { available: false, reason: 'The selected column must contain numeric values only.' };
  const parsedNullMean = typeof nullMean === 'number' ? nullMean : numericValue(nullMean);
  if (!Number.isFinite(parsedNullMean)) return { available: false, reason: 'Enter a finite numeric null mean.' };

  const values = rows.map((row) => numericValue(row?.[columnIndex])).filter((value) => value !== null);
  if (values.length < minimumCellSize) {
    return { available: false, suppressed: true, reason: `Results are suppressed because the sample is below the selected minimum cell size (k=${minimumCellSize}).` };
  }
  if (values.length < 2) {
    return { available: false, reason: 'At least two complete numeric observations are needed.' };
  }
  const moments = numericMoments(values);
  if (!Number.isFinite(moments.mean) || !Number.isFinite(moments.sampleStandardDeviation)) {
    return { available: false, reason: 'The sample mean or variation is outside the representable numeric range.', count: values.length };
  }
  if (moments.sampleStandardDeviation === 0) {
    return { available: false, reason: 'The test is undefined for a constant sample.', count: values.length };
  }
  const difference = moments.mean - parsedNullMean;
  const standardError = moments.sampleStandardDeviation / Math.sqrt(values.length);
  const statistic = difference / standardError;
  const degreesOfFreedom = values.length - 1;
  const lowerTail = studentTCdf(-Math.abs(statistic), degreesOfFreedom);
  const pValue = Math.max(0, Math.min(1, 2 * lowerTail));
  const effectSize = difference / moments.sampleStandardDeviation;
  const confidenceInterval = meanConfidenceInterval(difference, moments.sampleStandardDeviation, values.length, confidenceLevel);
  if (![difference, standardError, statistic, lowerTail, pValue, effectSize].every(Number.isFinite)
    || !confidenceInterval.available) {
    return { available: false, reason: 'The test result is outside the representable numeric range.', count: values.length };
  }
  return {
    available: true,
    kind: 'one-sample-student-t',
    column,
    nullMean: parsedNullMean,
    alternative: 'two-sided',
    nullHypothesis: `The population mean of ${column} equals ${parsedNullMean}.`,
    alternativeHypothesis: `The population mean of ${column} differs from ${parsedNullMean}.`,
    count: values.length,
    skipped: rows.length - values.length,
    minimumCellSize,
    mean: moments.mean,
    meanDifference: difference,
    standardError,
    statistic,
    degreesOfFreedom,
    pValue,
    cohensD: effectSize,
    confidenceInterval: { ...confidenceInterval, lower: confidenceInterval.lower, upper: confidenceInterval.upper },
    assumptions: ['Observations are independent and representative of the target population.', 'The population distribution is approximately normal, especially for small samples.'],
    scope: 'One-sample, two-sided Student t test; assumptions are not tested; statistical significance does not establish practical importance or causation.',
  };
}

/** Export only test metadata and aggregate estimates; never export source observations. */
export function exportOneSampleTTestCsv(result) {
  const rows = [['Statistic', 'Value']];
  if (result?.available && result.kind === 'one-sample-student-t') {
    rows.push(
      ['Method', "One-sample, two-sided Student's t test"],
      ['Variable', result.column],
      ['Null hypothesis', result.nullHypothesis],
      ['Alternative hypothesis', result.alternativeHypothesis],
      ['Null mean', result.nullMean],
      ['Complete observations used', result.count],
      ['Rows skipped', result.skipped],
      ['Minimum cell size (k)', result.minimumCellSize],
      ['Sample mean', result.mean],
      ['Mean difference (sample minus null)', result.meanDifference],
      ['Standard error', result.standardError],
      ['t statistic', result.statistic],
      ['Degrees of freedom', result.degreesOfFreedom],
      ['Two-sided p-value', result.pValue],
      ["Cohen's d", result.cohensD],
      ['Confidence level', result.confidenceInterval.level],
      ['Mean difference CI lower', result.confidenceInterval.lower],
      ['Mean difference CI upper', result.confidenceInterval.upper],
      ['Confidence interval method', result.confidenceInterval.method],
      ['Assumptions (not tested)', result.assumptions.join('; ')],
      ['Scope and assumptions', result.scope],
      ['Anonymity', 'Aggregate-only output does not guarantee anonymity'],
    );
  } else {
    rows.push(['Status', 'Unavailable or suppressed; no sample statistics exported']);
    rows.push(['Reason', result?.reason || 'No test result is available.']);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

/** Calculate deterministic per-column summaries without modifying the source rows. */
export function summarizeResearchData(dataset, options = {}) {
  if (!dataset || !Array.isArray(dataset.headers) || !Array.isArray(dataset.rows)) return [];
  const minimumCellSize = disclosureThreshold(options.minimumCellSize ?? DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE);
  return dataset.headers.map((header, columnIndex) => {
    const values = dataset.rows.map((row) => String(row?.[columnIndex] ?? '').trim());
    const present = values.filter(Boolean);
    const numeric = present.map(numericValue);
    const isNumeric = present.length > 0 && numeric.every((value) => value !== null);
    const uniqueCount = new Set(present).size;
    const summary = {
      column: header,
      type: !present.length ? 'empty' : isNumeric ? 'numeric' : 'text',
      rows: values.length,
      missing: values.length - present.length,
      distinct: uniqueCount,
    };

    if (isNumeric) {
      const sorted = [...numeric].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
      summary.statisticsSuppressed = numeric.length < minimumCellSize;
      summary.minimumCellSize = minimumCellSize;
      const moments = numericMoments(numeric);
      const shape = numericShapeStatistics(numeric);
      const firstQuartile = quantile(sorted, 0.25);
      const thirdQuartile = quantile(sorted, 0.75);
      const frequencies = new Map();
      let modalFrequency = 1;
      for (const value of numeric) {
        const frequency = (frequencies.get(value) || 0) + 1;
        frequencies.set(value, frequency);
        modalFrequency = Math.max(modalFrequency, frequency);
      }
      const modes = modalFrequency > 1
        ? [...frequencies].filter(([, frequency]) => frequency === modalFrequency).map(([value]) => value).sort((a, b) => a - b)
        : [];
      const numericMedian = median(sorted);
      const absoluteDeviations = numeric.map((value) => Math.abs(value - numericMedian));
      const absoluteMedian = absoluteDeviations.every(Number.isFinite)
        ? median(absoluteDeviations.sort((a, b) => a - b))
        : null;
      const sampleVariance = moments.sampleStandardDeviation === null
        ? null
        : moments.sampleStandardDeviation ** 2;
      const standardError = moments.sampleStandardDeviation === null
        ? null
        : moments.sampleStandardDeviation / Math.sqrt(numeric.length);
      summary.statistics = summary.statisticsSuppressed ? null : {
        count: numeric.length,
        mean: moments.mean,
        median: numericMedian,
        modes,
        firstQuartile,
        thirdQuartile,
        interquartileRange: Number.isFinite(thirdQuartile - firstQuartile) ? thirdQuartile - firstQuartile : null,
        min: sorted[0],
        max: sorted[sorted.length - 1],
        range: Number.isFinite(sorted[sorted.length - 1] - sorted[0]) ? sorted[sorted.length - 1] - sorted[0] : null,
        sampleVariance: Number.isFinite(sampleVariance) ? sampleVariance : null,
        sampleStandardDeviation: moments.sampleStandardDeviation,
        standardError: Number.isFinite(standardError) ? standardError : null,
        medianAbsoluteDeviation: absoluteMedian,
        skewness: shape.skewness,
        excessKurtosis: shape.excessKurtosis,
        meanConfidenceInterval: meanConfidenceInterval(
          moments.mean,
          moments.sampleStandardDeviation,
          numeric.length,
          options.confidenceLevel ?? 0.95,
        ),
      };
    }
    return summary;
  });
}

export function getResearchDataChartRows(dataset, column, limit = 1000) {
  const index = dataset?.headers?.indexOf(column) ?? -1;
  if (index < 0 || !Array.isArray(dataset?.rows)) return [];
  // Do not display a partial numeric series when a decimal is unrepresentable.
  if (dataset.rows.some(row => numericCell(row?.[index]).outsideRange)) return [];
  return dataset.rows.slice(0, limit).flatMap((row, rowIndex) => {
    const value = numericValue(row?.[index]);
    return value === null ? [] : [{ row: rowIndex + 1, value }];
  });
}

function hashText(text) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function deterministicScatterSample(pairs, limit) {
  if (pairs.length <= limit) return [...pairs];
  const duplicateOccurrences = new Map();
  const ranked = pairs.map((pair) => {
    const pairKey = `${pair.first}\u0000${pair.second}`;
    const occurrence = duplicateOccurrences.get(pairKey) || 0;
    duplicateOccurrences.set(pairKey, occurrence + 1);
    const samplingKey = `${pairKey}\u0000${occurrence}`;
    return { pair, samplingKey, priority: hashText(samplingKey) };
  });
  return ranked
    .sort((left, right) => left.priority - right.priority
      || left.samplingKey.localeCompare(right.samplingKey)
      || left.pair.row - right.pair.row)
    .slice(0, limit)
    .map(({ pair }) => pair)
    .sort((left, right) => left.row - right.row);
}


/** Average ranks for ties, using exact numeric comparisons. */
function averageResearchRanks(values) {
  const order = values.map((value, index) => ({ value, index })).sort((a, b) => a.value < b.value ? -1 : a.value > b.value ? 1 : 0);
  const ranks = new Array(values.length);
  for (let start = 0; start < order.length;) {
    let end = start + 1;
    while (end < order.length && order[end].value === order[start].value) end += 1;
    const rank = (start + 1 + end) / 2;
    for (let i = start; i < end; i += 1) ranks[order[i].index] = rank;
    start = end;
  }
  return ranks;
}

function researchSpearmanRho(pairs) {
  const x = averageResearchRanks(pairs.map(pair => pair.first));
  const y = averageResearchRanks(pairs.map(pair => pair.second));
  const center = (pairs.length + 1) / 2;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (let i = 0; i < pairs.length; i += 1) {
    const dx = x[i] - center;
    const dy = y[i] - center;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  return xx > 0 && yy > 0 ? Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy))) : null;
}

function tiedPairCount(values) {
  const sorted = values.slice().sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  let ties = 0;
  for (let start = 0; start < sorted.length;) {
    let end = start + 1;
    while (end < sorted.length && sorted[end] === sorted[start]) end += 1;
    const count = end - start;
    ties += count * (count - 1) / 2;
    start = end;
  }
  return ties;
}

/** Kendall's tau-b with exact tie correction and O(n log n) discordance counting. */
function researchKendallTauB(pairs) {
  const pairCount = pairs.length * (pairs.length - 1) / 2;
  if (!Number.isFinite(pairCount) || pairCount === 0) return null;
  const tiedFirst = tiedPairCount(pairs.map(pair => pair.first));
  const tiedSecond = tiedPairCount(pairs.map(pair => pair.second));
  const ordered = pairs.slice().sort((a, b) => a.first < b.first ? -1 : a.first > b.first ? 1
    : a.second < b.second ? -1 : a.second > b.second ? 1 : 0);
  let tiedBoth = 0;
  for (let start = 0; start < ordered.length;) {
    let end = start + 1;
    while (end < ordered.length && ordered[end].first === ordered[start].first
      && ordered[end].second === ordered[start].second) end += 1;
    const count = end - start;
    tiedBoth += count * (count - 1) / 2;
    start = end;
  }

  const yValues = [...new Set(pairs.map(pair => pair.second))].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  const yRank = new Map(yValues.map((value, index) => [value, index + 1]));
  const tree = new Array(yValues.length + 1).fill(0);
  const prefixCount = (rank) => {
    let count = 0;
    for (let index = rank; index > 0; index -= index & -index) count += tree[index];
    return count;
  };
  const addRank = (rank) => {
    for (let index = rank; index < tree.length; index += index & -index) tree[index] += 1;
  };
  let previous = 0;
  let discordant = 0;
  for (let start = 0; start < ordered.length;) {
    let end = start + 1;
    while (end < ordered.length && ordered[end].first === ordered[start].first) end += 1;
    for (let index = start; index < end; index += 1) {
      const rank = yRank.get(ordered[index].second);
      discordant += previous - prefixCount(rank);
    }
    for (let index = start; index < end; index += 1) addRank(yRank.get(ordered[index].second));
    previous += end - start;
    start = end;
  }

  const comparablePairs = pairCount - tiedFirst - tiedSecond + tiedBoth;
  const denominator = Math.sqrt((pairCount - tiedFirst) * (pairCount - tiedSecond));
  if (!Number.isFinite(denominator) || denominator === 0 || !Number.isFinite(comparablePairs)) return null;
  const tau = (comparablePairs - 2 * discordant) / denominator;
  return Number.isFinite(tau) ? Math.max(-1, Math.min(1, tau)) : null;
}

/** Compare two numeric columns using complete pairs and descriptive Pearson r, Spearman rho and Kendall tau-b. */
export function compareResearchNumericColumns(dataset, firstColumn, secondColumn, options = {}) {
  const minimumCellSize = disclosureThreshold(options.minimumCellSize ?? DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE);
  const headers = Array.isArray(dataset?.headers) ? dataset.headers : [];
  const rows = Array.isArray(dataset?.rows) ? dataset.rows : [];
  const firstIndex = headers.indexOf(firstColumn);
  const secondIndex = headers.indexOf(secondColumn);
  if (firstIndex < 0 || secondIndex < 0 || firstIndex === secondIndex) {
    return { available: false, reason: 'Choose two different numeric columns.' };
  }

  const pairs = [];
  let incomplete = 0;
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex];
    const firstCell = numericCell(row?.[firstIndex]);
    const secondCell = numericCell(row?.[secondIndex]);
    if (firstCell.outsideRange || secondCell.outsideRange) return { available: false, reason: 'A numeric observation is outside the representable numeric range.' };
    const first = firstCell.value;
    const second = secondCell.value;
    if (first === null || second === null) {
      incomplete += 1;
      continue;
    }
    pairs.push({ first, second, row: rowIndex + 1 });
  }

  const requiredPairs = Math.max(3, minimumCellSize);
  if (pairs.length < requiredPairs) {
    return {
      available: false,
      reason: `At least ${requiredPairs} complete numeric pairs are needed at the selected disclosure threshold.`,
      pairs: pairs.length,
      incomplete,
      minimumCellSize,
    };
  }

  // Pearson r is unchanged by an independent translation and positive
  // scaling of each variable. Center before dividing when the span allows it.
  const firstMin = pairs.reduce((min, pair) => Math.min(min, pair.first), Infinity);
  const firstMax = pairs.reduce((max, pair) => Math.max(max, pair.first), -Infinity);
  const secondMin = pairs.reduce((min, pair) => Math.min(min, pair.second), Infinity);
  const secondMax = pairs.reduce((max, pair) => Math.max(max, pair.second), -Infinity);
  const firstPosition = positionWithinRange(firstMin, firstMax);
  const secondPosition = positionWithinRange(secondMin, secondMax);
  let firstMean = 0;
  let secondMean = 0;
  let firstSquares = 0;
  let secondSquares = 0;
  let coMoment = 0;
  pairs.forEach(({ first, second }, index) => {
    const count = index + 1;
    const scaledFirst = firstPosition(first);
    const scaledSecond = secondPosition(second);
    const firstDelta = scaledFirst - firstMean;
    const secondDelta = scaledSecond - secondMean;
    firstMean += firstDelta / count;
    secondMean += secondDelta / count;
    firstSquares += firstDelta * (scaledFirst - firstMean);
    secondSquares += secondDelta * (scaledSecond - secondMean);
    coMoment += firstDelta * (scaledSecond - secondMean);
  });

  const denominator = Math.sqrt(firstSquares * secondSquares);
  if (!Number.isFinite(denominator) || denominator === 0) {
    return {
      available: false,
      reason: 'Correlation is undefined when either column has no variation among complete pairs.',
      pairs: pairs.length,
      incomplete,
      minimumCellSize,
    };
  }

  const pearsonR = Math.max(-1, Math.min(1, coMoment / denominator));
  const plotLimit = DATA_LAB_SCATTER_LIMIT;
  const sampledPairs = deterministicScatterSample(pairs, plotLimit);
  const scatterSample = sampledPairs.map((point) => {
    return {
      ...point,
      xPosition: Math.max(0, Math.min(1, firstPosition(point.first))),
      yPosition: Math.max(0, Math.min(1, secondPosition(point.second))),
    };
  });
  return {
    available: Number.isFinite(pearsonR),
    kind: 'pearson-correlation',
    firstColumn,
    secondColumn,
    pairs: pairs.length,
    incomplete,
    minimumCellSize,
    scatterSampleSize: scatterSample.length,
    scatterLimit: plotLimit,
    samplingMethod: pairs.length <= plotLimit ? 'all complete pairs' : 'deterministic value-hash priority sample',
    firstMin,
    firstMax,
    secondMin,
    secondMax,
    scatterSample,
    pearsonR: Number.isFinite(pearsonR) ? pearsonR : null,
    spearmanRho: researchSpearmanRho(pairs),
    kendallTauB: researchKendallTauB(pairs),
  };
}

/** Describe one numeric variable within observed categories; no group test is performed. */
export function summarizeResearchNumericByCategory(dataset, numericColumn, categoryColumn, options = {}) {
  const minimumGroupSize = disclosureThreshold(options.minimumGroupSize ?? DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE);
  const headers = Array.isArray(dataset?.headers) ? dataset.headers : [];
  const rows = Array.isArray(dataset?.rows) ? dataset.rows : [];
  const numericIndex = headers.indexOf(numericColumn);
  const categoryIndex = headers.indexOf(categoryColumn);
  const types = summarizeResearchData(dataset).map((summary) => summary.type);
  if (numericIndex < 0 || categoryIndex < 0 || numericIndex === categoryIndex
    || types[numericIndex] !== 'numeric' || types[categoryIndex] !== 'text') {
    return { available: false, reason: 'Choose one numeric variable and one categorical variable.' };
  }

  const groups = new Map();
  let complete = 0;
  for (const row of rows) {
    const value = numericValue(row?.[numericIndex]);
    const category = String(row?.[categoryIndex] ?? '').trim();
    if (value === null || !category) continue;
    complete += 1;
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(value);
  }

  const allGroups = [...groups.entries()]
    .map(([category, values]) => {
      const moments = numericMoments(values);
      const sorted = [...values].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
      const middle = Math.floor(sorted.length / 2);
      const median = sorted.length % 2 ? sorted[middle] : midpoint(sorted[middle - 1], sorted[middle]);
      return {
        category,
        count: values.length,
        mean: moments.mean,
        median,
        min: sorted[0],
        max: sorted[sorted.length - 1],
        sampleStandardDeviation: moments.sampleStandardDeviation,
      };
    })
    .sort((left, right) => right.count - left.count || left.category.localeCompare(right.category));

  const suppressedGroups = allGroups.some((group) => group.count < minimumGroupSize);
  const publishableGroups = allGroups.filter((group) => group.count >= minimumGroupSize);
  const limit = 50;
  const displayedGroups = publishableGroups.slice(0, limit);
  const groupsTruncated = publishableGroups.length > limit;
  return {
    available: complete > 0,
    kind: 'numeric-by-category',
    numericColumn,
    categoryColumn,
    pairs: suppressedGroups ? null : complete,
    incomplete: suppressedGroups ? null : rows.length - complete,
    minimumGroupSize,
    totalGroups: suppressedGroups ? null : allGroups.length,
    omittedGroups: suppressedGroups ? null : Math.max(0, allGroups.length - displayedGroups.length),
    omittedObservations: suppressedGroups ? null : allGroups.slice(limit).reduce((sum, group) => sum + group.count, 0),
    hasSuppressedGroups: suppressedGroups,
    groupsTruncated,
    groups: displayedGroups,
    reason: displayedGroups.length ? undefined : suppressedGroups
      ? `All observed groups are below the selected minimum size (k=${minimumGroupSize}) and are suppressed.`
      : 'No complete numeric-category observations are available.',
  };
}

/** Export comparison metadata and aggregates only; never export source rows. */
export function exportResearchDataComparisonCsv(comparison) {
  let rows = [['Statistic', 'Value']];
  if (comparison?.available && comparison.kind === 'pearson-correlation') {
    rows.push(
      ['Variable 1', comparison.firstColumn],
      ['Variable 2', comparison.secondColumn],
      ['Pearson correlation (r)', comparison.pearsonR],
      ['Spearman rank correlation (rho)', comparison.spearmanRho],
      ['Kendall rank correlation (tau-b)', comparison.kendallTauB],
      ['Complete pairs used', comparison.pairs],
      ['Rows skipped', comparison.incomplete],
      ['Minimum complete pairs (k)', comparison.minimumCellSize],
      ['Scatter observations displayed', comparison.scatterSampleSize],
      ['Scatter sampling method', comparison.samplingMethod],
      ['Scope', 'Descriptive within-file linear and rank association; Spearman uses average ranks and Kendall tau-b uses tie correction; no p-value, population inference, or causal claim'],
    );
  } else if (comparison?.available && comparison.kind === 'numeric-by-category') {
    rows = [['Statistic', 'Value', '', '', '', '', '']];
    const metadata = [
      ['Numeric variable', comparison.numericColumn],
      ['Categorical variable', comparison.categoryColumn],
      ['Complete observations used', comparison.pairs],
      ['Rows skipped', comparison.incomplete],
      ['Minimum group size (k)', comparison.minimumGroupSize],
      ['Small groups suppressed', comparison.hasSuppressedGroups ? 'Yes' : 'No'],
      ...(comparison.totalGroups == null ? [] : [['Categories in file', comparison.totalGroups]]),
      ['Categories included in table', comparison.groups.length],
      ['Scope', 'Descriptive group summaries only; no group test, population inference, or causal claim. Aggregate output does not guarantee anonymity.'],
    ];
    rows.push(...metadata.map((row) => [...row, '', '', '', '', '']), ['', '', '', '', '', '', '']);
    rows.push(
      ['Category', 'Count', 'Mean', 'Median', 'Sample SD', 'Minimum', 'Maximum'],
      ...comparison.groups.map((group) => [group.category, group.count, group.mean, group.median, group.sampleStandardDeviation, group.min, group.max]),
    );
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

function csvCell(value) {
  const text = value == null ? '' : String(value);
  const safe = typeof value !== 'number' && /^[\s\uFEFF]*[=+@\t\r\n-]/u.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function exportResearchDataSummaryCsv(summaries) {
  const headers = ['Column', 'Type', 'Minimum cell size (k)', 'Disclosure', 'Rows', 'Missing', 'Distinct', 'Count', 'Mean', 'Median', 'Mode(s)', 'Minimum', 'Maximum', 'Range', 'Sample variance', 'Sample SD', 'Standard error', 'Q1 (type 7)', 'Q3 (type 7)', 'IQR (type 7)', 'Raw median absolute deviation', 'Adjusted Fisher-Pearson skewness', 'Unbiased excess kurtosis', 'Mean CI level', 'Mean CI lower', 'Mean CI upper', 'Mean CI method'];
  const rows = (Array.isArray(summaries) ? summaries : []).map((item) => [
    item.column,
    item.type,
    item.minimumCellSize,
    item.statisticsSuppressed ? 'Suppressed: below minimum cell size' : 'Not suppressed',
    item.statisticsSuppressed ? '' : item.rows,
    item.statisticsSuppressed ? '' : item.missing,
    item.statisticsSuppressed ? '' : item.distinct,
    item.statistics?.count,
    item.statistics?.mean,
    item.statistics?.median,
    item.statistics?.modes?.join('; '),
    item.statistics?.min,
    item.statistics?.max,
    item.statistics?.range,
    item.statistics?.sampleVariance,
    item.statistics?.sampleStandardDeviation,
    item.statistics?.standardError,
    item.statistics?.firstQuartile,
    item.statistics?.thirdQuartile,
    item.statistics?.interquartileRange,
    item.statistics?.medianAbsoluteDeviation,
    item.statistics?.skewness,
    item.statistics?.excessKurtosis,
    item.statistics?.meanConfidenceInterval?.level,
    item.statistics?.meanConfidenceInterval?.available ? item.statistics.meanConfidenceInterval.lower : '',
    item.statistics?.meanConfidenceInterval?.available ? item.statistics.meanConfidenceInterval.upper : '',
    item.statistics?.meanConfidenceInterval?.available ? item.statistics.meanConfidenceInterval.method : '',
  ]);
  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}


/** Paired Student t test on within-row differences (first minus second). */
export function pairedResearchTTest(dataset, firstColumn, secondColumn, options = {}) {
  const minimumCellSize = disclosureThreshold(options.minimumCellSize ?? DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE);
  const confidenceLevel = options.confidenceLevel ?? 0.95;
  if (!DATA_LAB_CONFIDENCE_LEVELS.includes(confidenceLevel)) throw new Error('Choose a supported confidence level: 90%, 95%, or 99%.');
  const first = dataset?.headers?.indexOf(firstColumn) ?? -1;
  const second = dataset?.headers?.indexOf(secondColumn) ?? -1;
  if (first < 0 || second < 0 || first === second || !Array.isArray(dataset?.rows)) {
    return { available: false, reason: 'Choose two different numeric columns.' };
  }
  const differences = [];
  for (const row of dataset.rows) {
    const rawA = String(row?.[first] ?? '').trim();
    const rawB = String(row?.[second] ?? '').trim();
    const a = numericValue(rawA);
    const b = numericValue(rawB);
    if ((rawA && a === null) || (rawB && b === null)) return { available: false, reason: 'Both columns must contain numeric values or blanks.' };
    if (a === null || b === null) continue;
    differences.push(a - b);
  }
  if (differences.length < minimumCellSize) return { available: false, suppressed: true, reason: 'Complete pairs are below the selected minimum cell size.' };
  if (differences.some(value => !Number.isFinite(value))) return { available: false, reason: 'A paired difference is outside the representable numeric range.' };
  const result = oneSampleTTest({ headers: ['Difference'], rows: differences.map(value => [String(value)]) }, 'Difference', 0, { minimumCellSize, confidenceLevel });
  if (!result.available) return result;
  return { ...result, kind: 'paired-student-t', firstColumn, secondColumn, skipped: dataset.rows.length - differences.length,
    nullHypothesis: 'The population mean paired difference is zero.',
    alternativeHypothesis: 'The population mean paired difference is nonzero.',
    assumptions: ['Rows represent correctly matched observations; pairs are independent of one another.', 'Within-pair differences are approximately normally distributed, especially for small samples.'],
    scope: 'Two-sided paired Student t test; effect size is Cohen’s dz; assumptions are not tested.' };
}

export function exportPairedResearchTTestCsv(result) {
  const rows = [['Statistic', 'Value']];
  if (result?.available && result.kind === 'paired-student-t') {
    rows.push(['Method', 'Two-sided paired Student t test'], ['First variable', result.firstColumn], ['Second variable', result.secondColumn],
      ['Complete pairs', result.count], ['Rows skipped', result.skipped], ['Minimum cell size (k)', result.minimumCellSize],
      ['Mean difference (first minus second)', result.meanDifference], ['Standard error', result.standardError],
      ['t statistic', result.statistic], ['Degrees of freedom', result.degreesOfFreedom], ['Two-sided p-value', result.pValue],
      ["Cohen's dz", result.cohensD], ['Confidence level', result.confidenceInterval.level],
      ['CI lower', result.confidenceInterval.lower], ['CI upper', result.confidenceInterval.upper],
      ['Assumptions (not tested)', result.assumptions.join('; ')], ['Anonymity', 'Aggregate-only output does not guarantee anonymity']);
  } else rows.push(['Status', 'Unavailable or suppressed'], ['Reason', result?.reason || 'No result available.']);
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}


/** Two-sided Welch or pooled-variance Student t test for independent groups. */
export function independentResearchTTest(dataset, outcome, group, options = {}) {
  const minimumCellSize = disclosureThreshold(options.minimumCellSize ?? DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE);
  const confidenceLevel = options.confidenceLevel ?? 0.95;
  const method = options.method ?? 'welch';
  if (!DATA_LAB_CONFIDENCE_LEVELS.includes(confidenceLevel)) throw new Error('Unsupported confidence level.');
  if (!['welch', 'student'].includes(method)) throw new Error('Unsupported independent test method.');
  const i = dataset?.headers?.indexOf(outcome) ?? -1;
  const j = dataset?.headers?.indexOf(group) ?? -1;
  if (i < 0 || j < 0 || i === j || !Array.isArray(dataset?.rows)) return { available: false, reason: 'Choose different numeric outcome and grouping columns.' };
  const groups = new Map();
  let skipped = 0;
  for (const row of dataset.rows) {
    const raw = String(row?.[i] ?? '').trim();
    const label = String(row?.[j] ?? '').trim();
    const value = numericValue(raw);
    if (raw && value === null) return { available: false, reason: 'Outcome must contain numeric values or blanks.' };
    if (value === null || !label) { skipped += 1; continue; }
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(value);
  }
  if (groups.size !== 2) return { available: false, reason: 'Exactly two groups with complete observations are required.' };
  const entries = [...groups.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const [[firstLabel, first], [secondLabel, second]] = entries;
  if (first.length < minimumCellSize || second.length < minimumCellSize) return { available: false, suppressed: true, reason: 'At least one group is below the selected minimum cell size.' };
  if (first.length < 2 || second.length < 2) return { available: false, reason: 'Each group needs at least two observations.' };
  const a = numericMoments(first);
  const b = numericMoments(second);
  const n = first.length;
  const m = second.length;
  if (![a.mean, b.mean, a.sampleStandardDeviation, b.sampleStandardDeviation].every(Number.isFinite)) return { available: false, reason: 'Group statistics exceed numeric range.' };
  const scale = Math.max(a.sampleStandardDeviation, b.sampleStandardDeviation);
  if (!(scale > 0)) return { available: false, reason: 'Both groups have zero variation.' };
  const va = (a.sampleStandardDeviation / scale) ** 2;
  const vb = (b.sampleStandardDeviation / scale) ** 2;
  const pooled = Math.sqrt(((n - 1) * va + (m - 1) * vb) / (n + m - 2));
  const wa = va / n;
  const wb = vb / m;
  const df = method === 'student' ? n + m - 2 : (wa + wb) ** 2 / (wa ** 2 / (n - 1) + wb ** 2 / (m - 1));
  const standardError = scale * (method === 'student' ? pooled * Math.sqrt(1 / n + 1 / m) : Math.sqrt(wa + wb));
  const difference = a.mean - b.mean;
  const statistic = difference / standardError;
  const pValue = Math.max(0, Math.min(1, 2 * studentTCdf(-Math.abs(statistic), df)));
  const critical = studentTQuantile(1 - (1 - confidenceLevel) / 2, df);
  const lower = difference - critical * standardError;
  const upper = difference + critical * standardError;
  const cohensD = (difference / scale) / pooled;
  if (!(standardError > 0) || ![df, statistic, pValue, lower, upper, cohensD].every(Number.isFinite)) return { available: false, reason: 'Test results exceed numeric range.' };
  return { available: true, kind: 'independent-t', method, outcome, group, firstLabel, secondLabel, n, m, skipped, minimumCellSize,
    firstMean: a.mean, secondMean: b.mean, difference, standardError, statistic, df, pValue, cohensD,
    confidenceInterval: { level: confidenceLevel, lower, upper },
    assumptions: ['Observations are independent within and across groups.', 'Outcome distributions are approximately normal, especially with small samples.', ...(method === 'student' ? ['Population variances are equal.'] : [])],
  };
}

export function exportIndependentResearchTTestCsv(result) {
  const rows = [['Statistic', 'Value']];
  if (result?.available && result.kind === 'independent-t') {
    rows.push(['Method', result.method === 'welch' ? 'Welch two-sided t test' : 'Pooled Student two-sided t test'],
      ['Outcome', result.outcome], ['Grouping variable', result.group], ['First group', result.firstLabel], ['Second group', result.secondLabel],
      ['First n', result.n], ['Second n', result.m], ['Skipped rows', result.skipped], ['Minimum cell size (k)', result.minimumCellSize],
      ['First mean', result.firstMean], ['Second mean', result.secondMean], ['Difference (first minus second)', result.difference],
      ['Standard error', result.standardError], ['t', result.statistic], ['df', result.df], ['Two-sided p-value', result.pValue], ["Cohen's d (pooled SD)", result.cohensD],
      ['Confidence level', result.confidenceInterval.level], ['CI lower', result.confidenceInterval.lower], ['CI upper', result.confidenceInterval.upper],
      ['Assumptions (not tested)', result.assumptions.join('; ')], ['Anonymity', 'Aggregate-only output does not guarantee anonymity']);
  } else rows.push(['Status', 'Unavailable or suppressed'], ['Reason', result?.reason || 'No result available.']);
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}


/** Classical fixed-effects one-way ANOVA for independent groups. */
export function researchOneWayAnova(dataset, outcome, group, options = {}) {
  const k = disclosureThreshold(options.minimumCellSize ?? DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE);
  const i = dataset?.headers?.indexOf(outcome) ?? -1;
  const j = dataset?.headers?.indexOf(group) ?? -1;
  if (i < 0 || j < 0 || i === j || !Array.isArray(dataset?.rows)) return { available: false, reason: 'Choose distinct numeric outcome and grouping columns.' };
  const groups = new Map();
  let skipped = 0;
  let scale = 0;
  for (const row of dataset.rows) {
    const raw = String(row?.[i] ?? '').trim();
    const label = String(row?.[j] ?? '').trim();
    const value = numericValue(raw);
    if (raw && value === null) return { available: false, reason: 'Outcome must contain numeric values or blanks.' };
    if (value === null || !label) { skipped += 1; continue; }
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(value);
    scale = Math.max(scale, Math.abs(value));
  }
  if (groups.size < 2) return { available: false, reason: 'At least two groups with complete observations are required.' };
  if ([...groups.values()].some(values => values.length < k)) return { available: false, suppressed: true, reason: 'At least one group is below the selected minimum cell size.' };
  if ([...groups.values()].some(values => values.length < 2)) return { available: false, reason: 'Every group must contain at least two observations.' };
  if (!(scale > 0)) return { available: false, reason: 'All observations have zero variation.' };
  const all = [...groups.values()].flat();
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min;
  if (!(span > 0)) return { available: false, reason: 'All observations have zero variation.' };
  const normalize = positionWithinRange(min, max);
  const stats = [...groups.entries()].map(([label, values]) => {
    const normalized = values.map(normalize);
    const mean = normalized.reduce((s, v) => s + v, 0) / normalized.length;
    return { label, count: values.length, mean, within: normalized.reduce((s, v) => s + (v - mean) ** 2, 0), originalMean: numericMoments(values).mean };
  });
  const n = all.length;
  const grand = stats.reduce((s, g) => s + g.mean * g.count, 0) / n;
  const between = stats.reduce((s, g) => s + g.count * (g.mean - grand) ** 2, 0);
  const within = stats.reduce((s, g) => s + g.within, 0);
  const dfBetween = stats.length - 1;
  const dfWithin = n - stats.length;
  const msBetween = between / dfBetween;
  const msWithin = within / dfWithin;
  if (!(msWithin > 0)) return { available: false, reason: 'Within-group variance is zero; classical finite F inference is unavailable.' };
  const statistic = msBetween / msWithin;
  // F survival probability via the regularized incomplete beta function.
  const pValue = betaInc(1 / (1 + statistic * dfBetween / dfWithin), dfWithin / 2, dfBetween / 2);
  const etaSquared = between / (between + within);
  const omegaSquared = (between - dfBetween * msWithin) / (between + within + msWithin);
  if (![statistic, pValue, etaSquared, omegaSquared].every(Number.isFinite) || pValue < 0 || pValue > 1) return { available: false, reason: 'ANOVA results exceed the supported numerical range.' };
  const unitFactor = Number.isFinite(span) ? span : Infinity;
  const restore = value => {
    const original = value === 0 ? 0 : (Math.sqrt(value) * unitFactor) ** 2;
    return Number.isFinite(original) ? original : null;
  };
  return { available: true, kind: 'one-way-anova', outcome, group, n, skipped, minimumCellSize: k,
    statistic, pValue, dfBetween, dfWithin, etaSquared, omegaSquared,
    ssBetween: restore(between), ssWithin: restore(within), ssTotal: restore(between + within),
    msBetween: restore(msBetween), msWithin: restore(msWithin),
    groups: stats.map(g => ({ label: g.label, count: g.count, mean: g.originalMean })),
    assumptions: ['Independent observations.', 'Approximately normal residuals within groups.', 'Equal population variances across groups.'],
  };
}

/** Welch's heteroscedastic one-way ANOVA for independent groups. */
export function researchWelchAnova(dataset, outcome, group, options = {}) {
  const minimumCellSize = disclosureThreshold(options.minimumCellSize ?? DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE);
  const i = dataset?.headers?.indexOf(outcome) ?? -1;
  const j = dataset?.headers?.indexOf(group) ?? -1;
  if (i < 0 || j < 0 || i === j || !Array.isArray(dataset?.rows)) return { available: false, reason: 'Choose distinct numeric outcome and grouping columns.' };
  const groups = new Map();
  let skipped = 0;
  for (const row of dataset.rows) {
    const raw = String(row?.[i] ?? '').trim();
    const label = String(row?.[j] ?? '').trim();
    const value = numericValue(raw);
    if (raw && value === null) return { available: false, reason: 'Outcome must contain numeric values or blanks.' };
    if (value === null || !label) { skipped += 1; continue; }
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(value);
  }
  if (groups.size < 2) return { available: false, reason: 'At least two groups with complete observations are required.' };
  if ([...groups.values()].some(values => values.length < minimumCellSize)) return { available: false, suppressed: true, reason: 'At least one group is below the selected minimum cell size.' };
  if ([...groups.values()].some(values => values.length < 2)) return { available: false, reason: 'Every group must contain at least two observations.' };
  const all = [...groups.values()].flat();
  const minimum = Math.min(...all);
  const maximum = Math.max(...all);
  if (minimum === maximum) return { available: false, reason: 'All observations have zero variation.' };
  const normalize = positionWithinRange(minimum, maximum);
  const stats = [...groups.entries()].map(([label, values]) => {
    const normalized = values.map(normalize);
    const mean = normalized.reduce((sum, value) => sum + value, 0) / normalized.length;
    const within = normalized.reduce((sum, value) => sum + (value - mean) ** 2, 0);
    return { label, count: values.length, mean, variance: within / (values.length - 1), originalMean: numericMoments(values).mean };
  });
  if (stats.some(item => !(item.variance > 0) || !Number.isFinite(item.variance))) {
    return { available: false, reason: 'Welch ANOVA requires nonzero within-group variation in every group.' };
  }
  const weights = stats.map(item => item.count / item.variance);
  const weightTotal = weights.reduce((sum, value) => sum + value, 0);
  const weightedMean = stats.reduce((sum, item, index) => sum + weights[index] * item.mean, 0) / weightTotal;
  const dfBetween = stats.length - 1;
  const correctionTerm = stats.reduce((sum, item, index) => sum + (1 - weights[index] / weightTotal) ** 2 / (item.count - 1), 0);
  const correction = 1 + (2 * (stats.length - 2) / (stats.length ** 2 - 1)) * correctionTerm;
  const numerator = stats.reduce((sum, item, index) => sum + weights[index] * (item.mean - weightedMean) ** 2, 0) / dfBetween;
  const statistic = numerator / correction;
  const dfWithin = (stats.length ** 2 - 1) / (3 * correctionTerm);
  const pValue = betaInc(1 / (1 + statistic * dfBetween / dfWithin), dfWithin / 2, dfBetween / 2);
  if (!(weightTotal > 0) || !(correctionTerm > 0) || !(correction > 0) || ![statistic, dfWithin, pValue].every(Number.isFinite) || statistic < 0 || pValue < 0 || pValue > 1) {
    return { available: false, reason: 'Welch ANOVA results exceed the supported numerical range.' };
  }
  return { available: true, kind: 'welch-one-way-anova', method: 'welch', outcome, group, n: all.length, skipped, minimumCellSize,
    statistic, pValue, dfBetween, dfWithin,
    groups: stats.map(item => ({ label: item.label, count: item.count, mean: item.originalMean })),
    assumptions: ['Observations are independent within and across groups.', 'Outcome distributions are approximately normal within each group, especially with small samples.', 'Population variances may differ across groups.'],
  };
}

/** Tie-corrected Kruskal–Wallis H test with a chi-square approximation. */
export function researchKruskalWallis(dataset, outcome, group, options = {}) {
  const minimumCellSize = disclosureThreshold(options.minimumCellSize ?? DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE);
  const i = dataset?.headers?.indexOf(outcome) ?? -1;
  const j = dataset?.headers?.indexOf(group) ?? -1;
  if (i < 0 || j < 0 || i === j || !Array.isArray(dataset?.rows)) return { available: false, reason: 'Choose distinct numeric outcome and grouping columns.' };
  const groups = new Map();
  let skipped = 0;
  for (const row of dataset.rows) {
    const raw = String(row?.[i] ?? '').trim();
    const label = String(row?.[j] ?? '').trim();
    const value = numericValue(raw);
    if (raw && value === null) return { available: false, reason: 'Outcome must contain numeric values or blanks.' };
    if (value === null || !label) { skipped += 1; continue; }
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(value);
  }
  if (groups.size < 2) return { available: false, reason: 'At least two groups with complete observations are required.' };
  if ([...groups.values()].some(values => values.length < minimumCellSize)) return { available: false, suppressed: true, reason: 'At least one group is below the selected minimum cell size.' };
  if ([...groups.values()].some(values => values.length < 5)) return { available: false, reason: 'The chi-square approximation requires at least five observations in every group.' };
  const observations = [...groups.entries()].flatMap(([label, values]) => values.map(value => ({ label, value })));
  observations.sort((a, b) => a.value - b.value);
  const rankSums = new Map([...groups.keys()].map(label => [label, 0]));
  let tieCorrectionNumerator = 0;
  for (let start = 0; start < observations.length;) {
    let end = start + 1;
    while (end < observations.length && observations[end].value === observations[start].value) end += 1;
    const tieSize = end - start;
    const averageRank = ((start + 1) + end) / 2;
    for (let index = start; index < end; index += 1) {
      rankSums.set(observations[index].label, rankSums.get(observations[index].label) + averageRank);
    }
    tieCorrectionNumerator += tieSize ** 3 - tieSize;
    start = end;
  }
  const n = observations.length;
  const tieCorrection = 1 - tieCorrectionNumerator / (n ** 3 - n);
  if (!(tieCorrection > 0) || !Number.isFinite(tieCorrection)) return { available: false, reason: 'All observations are tied; a rank test cannot be estimated.' };
  let uncorrected = 0;
  for (const [label, values] of groups) uncorrected += rankSums.get(label) ** 2 / values.length;
  const statistic = Math.max(0, (12 / (n * (n + 1)) * uncorrected - 3 * (n + 1)) / tieCorrection);
  const degreesOfFreedom = groups.size - 1;
  const pValue = gammaInc(statistic / 2, degreesOfFreedom / 2, true, true);
  if (![statistic, degreesOfFreedom, pValue].every(Number.isFinite) || pValue < 0 || pValue > 1) return { available: false, reason: 'Kruskal–Wallis results exceed the supported numerical range.' };
  const orderedGroups = [...groups.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  return { available: true, kind: 'kruskal-wallis', outcome, group, n, skipped, minimumCellSize,
    statistic, degreesOfFreedom, pValue, tieCorrection,
    groups: orderedGroups.map(([label, values]) => ({ label, count: values.length, median: median([...values].sort((a, b) => a - b)) })),
    assumptions: ['Observations are independent within and across groups.', 'The outcome is ordinal or continuous.', 'For a location/median interpretation, group distributions have similar shapes.', 'The chi-square p-value is an approximation and each group needs at least five observations.'],
  };
}

/** Dunn pairwise comparisons after a significant Kruskal–Wallis test, with Holm FWER adjustment. */
export function researchDunnPostHoc(dataset, outcome, group, options = {}) {
  const alpha = options.alpha ?? 0.05;
  const omnibus = researchKruskalWallis(dataset, outcome, group, options);
  if (!Number.isFinite(alpha) || alpha <= 0 || alpha >= 1) return { available: false, reason: 'Alpha must be a number greater than zero and less than one.' };
  if (!omnibus.available) return { available: false, reason: omnibus.reason, suppressed: omnibus.suppressed };
  if (omnibus.pValue >= alpha) return { available: false, reason: `Dunn follow-up is shown only when the Kruskal–Wallis result is below α=${alpha}.` };
  const i = dataset.headers.indexOf(outcome);
  const j = dataset.headers.indexOf(group);
  const groups = new Map();
  for (const row of dataset.rows) {
    const raw = String(row?.[i] ?? '').trim();
    const label = String(row?.[j] ?? '').trim();
    const value = numericValue(raw);
    if (value !== null && label) {
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(value);
    }
  }
  if (groups.size > 20) return { available: false, reason: 'Dunn follow-up supports at most 20 groups to keep pairwise comparisons bounded.' };
  const observations = [...groups.entries()].flatMap(([label, values]) => values.map(value => ({ label, value })));
  observations.sort((a, b) => a.value - b.value);
  const rankSums = new Map([...groups.keys()].map(label => [label, 0]));
  let tieCorrectionNumerator = 0;
  for (let start = 0; start < observations.length;) {
    let end = start + 1;
    while (end < observations.length && observations[end].value === observations[start].value) end += 1;
    const tieSize = end - start;
    const averageRank = ((start + 1) + end) / 2;
    for (let index = start; index < end; index += 1) {
      const label = observations[index].label;
      rankSums.set(label, rankSums.get(label) + averageRank);
    }
    tieCorrectionNumerator += tieSize ** 3 - tieSize;
    start = end;
  }
  const n = observations.length;
  const tieCorrection = 1 - tieCorrectionNumerator / (n ** 3 - n);
  const ordered = [...groups.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const rawComparisons = [];
  for (let first = 0; first < ordered.length; first += 1) {
    for (let second = first + 1; second < ordered.length; second += 1) {
      const [firstLabel, firstValues] = ordered[first];
      const [secondLabel, secondValues] = ordered[second];
      const meanRankDifference = rankSums.get(firstLabel) / firstValues.length - rankSums.get(secondLabel) / secondValues.length;
      const standardError = Math.sqrt((n * (n + 1) / 12) * tieCorrection * (1 / firstValues.length + 1 / secondValues.length));
      const z = meanRankDifference / standardError;
      const pValue = gammaInc((z * z) / 2, 0.5, true, true);
      if (!Number.isFinite(z) || !Number.isFinite(pValue) || pValue < 0 || pValue > 1) return { available: false, reason: 'Dunn results exceed the supported numerical range.' };
      rawComparisons.push({ firstLabel, secondLabel, nFirst: firstValues.length, nSecond: secondValues.length, meanRankDifference, z, pValue });
    }
  }
  const sorted = rawComparisons.map((item, index) => ({ ...item, index })).sort((a, b) => a.pValue - b.pValue || a.index - b.index);
  let runningAdjusted = 0;
  const adjusted = new Array(rawComparisons.length);
  for (let rank = 0; rank < sorted.length; rank += 1) {
    runningAdjusted = Math.max(runningAdjusted, Math.min(1, (sorted.length - rank) * sorted[rank].pValue));
    adjusted[sorted[rank].index] = runningAdjusted;
  }
  return { available: true, kind: 'dunn-holm', alpha, adjustment: 'Holm family-wise error rate', tieCorrection,
    omnibusPValue: omnibus.pValue,
    comparisons: rawComparisons.map((item, index) => ({ ...item, adjustedPValue: adjusted[index], significant: adjusted[index] < alpha })) };
}

export function exportResearchAnovaCsv(result) {
  const rows = [['Statistic', 'Value']];
  if (result?.available && ['one-way-anova', 'welch-one-way-anova'].includes(result.kind)) {
    rows.push(['Method', result.kind === 'welch-one-way-anova' ? 'Welch one-way ANOVA' : 'Classical one-way ANOVA'], ['Outcome', result.outcome], ['Grouping variable', result.group],
      ['Complete observations', result.n], ['Skipped rows', result.skipped], ['Minimum cell size (k)', result.minimumCellSize],
      ['F statistic', result.statistic], ['Between df', result.dfBetween], ['Within df', result.dfWithin], ['p-value', result.pValue],
      ...(result.kind === 'one-way-anova' ? [['Between SS', result.ssBetween], ['Within SS', result.ssWithin], ['Total SS', result.ssTotal], ['Between MS', result.msBetween], ['Within MS', result.msWithin], ['Eta squared', result.etaSquared], ['Omega squared (untruncated)', result.omegaSquared]] : []),
      ['Assumptions (not tested)', result.assumptions.join('; ')],
      ['Scope', 'Omnibus test only; no pairwise conclusions or causation'], ['Anonymity', 'Aggregate-only output does not guarantee anonymity']);
    for (const g of result.groups) rows.push(['Group', g.label], ['Group n', g.count], ['Group mean', g.mean]);
  } else rows.push(['Status', 'Unavailable or suppressed'], ['Reason', result?.reason || 'No result available.']);
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}

/** Exact two-sided Mann–Whitney U for small independent samples without ties.
 * Larger or tied samples return descriptive U only, never an approximate p-value.
 */
export function researchMannWhitney(dataset, outcome, group, options = {}) {
  const minimumCellSize = disclosureThreshold(options.minimumCellSize ?? DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE);
  const i = dataset?.headers?.indexOf(outcome) ?? -1;
  const j = dataset?.headers?.indexOf(group) ?? -1;
  if (i < 0 || j < 0 || i === j || !Array.isArray(dataset?.rows)) return { available: false, reason: 'Choose distinct numeric outcome and grouping columns.' };
  const groups = new Map();
  let skipped = 0;
  for (const row of dataset.rows) {
    const raw = String(row?.[i] ?? '').trim();
    const label = String(row?.[j] ?? '').trim();
    const value = numericValue(raw);
    if (raw && value === null) return { available: false, reason: 'Outcome must contain numeric values or blanks.' };
    if (value === null || !label) { skipped += 1; continue; }
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(value);
  }
  if (groups.size !== 2) return { available: false, reason: 'Exactly two groups with complete observations are required.' };
  const [[firstLabel, first], [secondLabel, second]] = [...groups.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const n = first.length;
  const m = second.length;
  if (Math.min(n, m) < minimumCellSize) return { available: false, suppressed: true, reason: 'At least one group is below the selected minimum cell size.' };
  const values = [...first, ...second];
  const ranks = averageResearchRanks(values);
  const statistic = ranks.slice(0, n).reduce((sum, rank) => sum + rank, 0) - n * (n + 1) / 2;
  const hasTies = new Set(values).size !== values.length;
  let pValue = null;
  // Enumerate rank-sum counts by dynamic programming. N <= 20 keeps both
  // computation and integer counts bounded; each subset is equally likely.
  if (!hasTies && n + m <= 20) {
    const maxSum = n * (2 * (n + m) - n + 1) / 2;
    const counts = Array.from({ length: n + 1 }, () => new Float64Array(maxSum + 1));
    counts[0][0] = 1;
    for (let rank = 1; rank <= n + m; rank += 1) {
      for (let k = Math.min(n, rank); k >= 1; k -= 1) {
        for (let sum = maxSum; sum >= rank; sum -= 1) counts[k][sum] += counts[k - 1][sum - rank];
      }
    }
    const lowerU = Math.min(statistic, n * m - statistic);
    let tail = 0;
    let total = 0;
    for (let sum = 0; sum <= maxSum; sum += 1) {
      total += counts[n][sum];
      if (sum - n * (n + 1) / 2 <= lowerU) tail += counts[n][sum];
    }
    pValue = Math.min(1, 2 * tail / total);
  }
  return { available: true, kind: 'mann-whitney-u', outcome, group, firstLabel, secondLabel, n, m, skipped, minimumCellSize,
    statistic, secondU: n * m - statistic, rankBiserial: 2 * statistic / (n * m) - 1, hasTies, pValue,
    method: pValue === null ? 'descriptive-only' : 'exact-two-sided',
    assumptions: ['Independent observations within and across groups.', 'Exact inference assumes exchangeability under the null and no ties.', 'A location interpretation requires similarly shaped distributions.'],
  };
}

export function exportResearchMannWhitneyCsv(result) {
  const rows = [['Statistic', 'Value']];
  if (result?.available && result.kind === 'mann-whitney-u') {
    rows.push(['Method', 'Mann–Whitney U'], ['Outcome', result.outcome], ['Grouping variable', result.group],
      ['First group', result.firstLabel], ['Second group', result.secondLabel], ['First n', result.n], ['Second n', result.m],
      ['Skipped rows', result.skipped], ['Minimum cell size (k)', result.minimumCellSize], ['First U', result.statistic],
      ['Second U', result.secondU], ['Rank-biserial (first minus second)', result.rankBiserial],
      ['Ties', result.hasTies ? 'Yes' : 'No'], ['Inference', result.method], ['Exact two-sided p-value', result.pValue],
      ['Assumptions (not tested)', result.assumptions.join('; ')], ['Anonymity', 'Aggregate-only output does not guarantee anonymity']);
  } else rows.push(['Status', 'Unavailable or suppressed'], ['Reason', result?.reason || 'No result available.']);
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}

export function exportResearchKruskalWallisCsv(result) {
  const rows = [['Statistic', 'Value']];
  if (result?.available && result.kind === 'kruskal-wallis') {
    rows.push(['Method', 'Kruskal–Wallis rank-sum test'], ['Outcome', result.outcome], ['Grouping variable', result.group],
      ['Complete observations', result.n], ['Skipped rows', result.skipped], ['Minimum cell size (k)', result.minimumCellSize],
      ['H statistic (tie corrected)', result.statistic], ['Degrees of freedom', result.degreesOfFreedom], ['Asymptotic p-value', result.pValue],
      ['Tie correction factor', result.tieCorrection], ['Assumptions (not tested)', result.assumptions.join('; ')],
      ['Scope', result.postHoc?.available ? 'Omnibus plus Dunn pairwise follow-up; results are approximate and do not establish causation' : 'Omnibus test only; a significant result does not identify differing groups'], ['Anonymity', 'Aggregate-only output does not guarantee anonymity']);
    for (const group of result.groups) rows.push(['Group', group.label], ['Group n', group.count], ['Group median', group.median]);
    if (result.postHoc?.available) {
      rows.push(['Post-hoc method', "Dunn's two-sided pooled-rank z approximation"], ['Multiple-comparison adjustment', 'Holm family-wise error rate'], ['Alpha', result.postHoc.alpha]);
      for (const comparison of result.postHoc.comparisons) rows.push(['Pairwise comparison', `${comparison.firstLabel} vs ${comparison.secondLabel}`], ['Mean rank difference', comparison.meanRankDifference], ['Dunn z', comparison.z], ['Unadjusted p-value', comparison.pValue], ['Holm-adjusted p-value', comparison.adjustedPValue]);
    }
  } else rows.push(['Status', 'Unavailable or suppressed'], ['Reason', result?.reason || 'No result available.']);
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}

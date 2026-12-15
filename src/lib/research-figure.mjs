const XML_ESCAPES = Object.freeze({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' });

function xml(value) {
  return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '\uFFFD').replace(/[&<>"']/g, (character) => XML_ESCAPES[character]);
}

function finiteRows(rows) {
  if (!Array.isArray(rows) || rows.length > 80) throw new Error('Figures support at most 80 plotted rows.');
  let previous = 0;
  return Array.from(rows, item => {
    const { row, value } = item ?? {};
    if (!Number.isSafeInteger(row) || row < 1 || !Number.isFinite(value)) throw new Error('Figure rows must contain a positive row number and a finite value.');
    if (row <= previous) throw new Error('Figure row numbers must be unique and in increasing file order.');
    previous = row;
    return { row, value };
  });
}

/** Scale before subtraction to avoid overflow at opposite finite extremes. */
export function researchFigureScale(rows) {
  const values = finiteRows(rows).map(({ value }) => value);
  const magnitude = Math.max(0, ...values.map(Math.abs)) || 1;
  const min = Math.min(0, ...values.map(value => value / magnitude));
  const max = Math.max(0, ...values.map(value => value / magnitude));
  const upper = min === max ? 1 : max;
  const range = upper - min;
  const fraction = value => (upper - value / magnitude) / range;
  const zero = fraction(0);
  return {
    zero,
    fraction,
    bar: value => {
      const height = Math.abs(value / magnitude) / range;
      return { top: value >= 0 ? Math.max(0, zero - height) : zero, height };
    },
    tick: index => (upper - range * (index / 4)) * magnitude,
  };
}

/** Use the same bounded default in preview and export, without cutting a surrogate pair. */
export function defaultResearchFigureTitle(column) {
  const suffix = ' values by row';
  let prefix = String(column ?? '').trim().slice(0, 200 - suffix.length);
  prefix = prefix.replace(/[\uD800-\uDBFF]$/, '');
  return prefix + suffix;
}

/** Build a self-contained, editable SVG for the exact values shown by the Data Lab chart. */
export function buildResearchFigureSvg(column, inputRows, options = {}) {
  const label = String(column || '').trim();
  if (!label || label.length > 200) throw new Error('A figure label between 1 and 200 characters is required.');
  const title = String(options.title || defaultResearchFigureTitle(label)).trim();
  const yAxisLabel = String(options.yAxisLabel || label).trim();
  if (!title || title.length > 200 || !yAxisLabel || yAxisLabel.length > 200) throw new Error('Figure title and y-axis label must each contain 1 to 200 characters.');
  const rows = finiteRows(inputRows);
  if (!rows.length) throw new Error('At least one numeric value is required to export a figure.');

  const width = 800;
  const height = 338;
  const left = 64;
  const top = 35;
  const plotWidth = 720;
  const plotHeight = 210;
  const scale = researchFigureScale(rows);
  const zeroY = top + scale.zero * plotHeight;
  const step = plotWidth / rows.length;
  const barWidth = Math.max(2, Math.min(28, step * 0.7));
  const ticks = Array.from({ length: 5 }, (_, index) => {
    const value = scale.tick(index);
    const y = top + ((index / 4) * plotHeight);
    return `<g><line x1="${left}" y1="${y}" x2="${left + plotWidth}" y2="${y}" stroke="#cbd5e1" stroke-dasharray="4 4"/><text x="${left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#334155">${xml(value === 0 ? '0' : value.toExponential(3))}</text></g>`;
  }).join('');
  const bars = rows.map(({ row, value }, index) => {
    const bar = scale.bar(value);
    const y = top + bar.top * plotHeight;
    const barHeight = bar.height * plotHeight;
    const x = left + (index * step) + ((step - barWidth) / 2);
    return `<rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="2" fill="#2563eb"><title>Row ${row}: ${xml(value)}</title></rect>`;
  }).join('');
  const tickIndexes = [...new Set([0, Math.floor((rows.length - 1) / 2), rows.length - 1])];
  const xTicks = tickIndexes.map((index) => `<text x="${left + (index * step) + (step / 2)}" y="265" text-anchor="middle" font-size="11" fill="#334155">${rows[index].row}</text>`).join('');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="figure-title figure-description">\n<title id="figure-title">${xml(title)}</title>\n<desc id="figure-description">Bar chart of ${xml(yAxisLabel)} by row number. Shows ${rows.length} numeric observations in file order. Values are not converted. Only the displayed observations are exported (maximum 80). Bars are equally spaced observations, not a continuous row-number scale.</desc>\n<rect width="100%" height="100%" fill="#ffffff"/>\n<text x="${width / 2}" y="20" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="600" fill="#0f172a">${xml(title)}</text>\n${ticks}\n<line x1="${left}" y1="${zeroY}" x2="${left + plotWidth}" y2="${zeroY}" stroke="#475569"/>\n${bars}\n${xTicks}\n<text transform="translate(16 ${top + (plotHeight / 2)}) rotate(-90)" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#334155">${xml(yAxisLabel)}</text>\n<text x="${left + (plotWidth / 2)}" y="290" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#334155">Observed row (file order)</text>\n<text x="${width / 2}" y="311" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#334155">Displayed observations: ${rows.length} (maximum 80). Equal spacing; missing rows are omitted.</text>\n<text x="${width / 2}" y="327" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#334155">Not an aggregate or a representative sample. Values are not converted.</text>\n</svg>\n`;
}

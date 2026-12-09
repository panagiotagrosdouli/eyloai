import { sha256ResearchFile } from './research-data-provenance.mjs';
import { buildResearchFigureSvg } from './research-figure.mjs';

const SHA256 = /^[a-f0-9]{64}$/;
const jsonBytes = value => new TextEncoder().encode(JSON.stringify(value));

function normalizedSource(source) {
  if (source == null) return null;
  if (typeof source !== 'object' || Array.isArray(source)
    || !SHA256.test(String(source.sha256 || ''))
    || !Number.isSafeInteger(source.file_bytes) || source.file_bytes < 0
    || !Number.isSafeInteger(source.data_rows) || source.data_rows < 0
    || !Number.isSafeInteger(source.columns) || source.columns < 0) {
    throw new Error('Source provenance must contain a valid SHA-256 digest and nonnegative dimensions.');
  }
  return {
    algorithm: 'SHA-256',
    file_name: typeof source.file_name === 'string' ? source.file_name.slice(0, 255) : '',
    file_bytes: source.file_bytes,
    sha256: source.sha256,
    data_rows: source.data_rows,
    columns: source.columns,
    scope: 'exact original local CSV file bytes',
  };
}

function validateRows(rows) {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 80) {
    throw new Error('Figure verification supports 1 to 80 plotted observations.');
  }
  const seen = new Set();
  return rows.map(({ row, value }) => {
    if (!Number.isSafeInteger(row) || row < 1 || !Number.isFinite(value) || seen.has(row)) {
      throw new Error('Figure verification requires unique source row numbers and finite plotted values.');
    }
    seen.add(row);
    return { row, value };
  });
}

/**
 * Create byte-level checksums for the exact SVG and plotted observation list.
 * Hashes establish file identity only; they do not validate scientific claims.
 * @param {{column?:string,title?:string,yAxisLabel?:string,rows?:Array<{row:number,value:number}>,svg?:string,source?:Record<string,any>|null,exportedAt?:string,subtle?:SubtleCrypto|null}} [options]
 */
export async function buildResearchFigureVerificationManifest({
  column, title, yAxisLabel, rows, svg, source = null,
  exportedAt = new Date().toISOString(), subtle = globalThis.crypto?.subtle,
} = {}) {
  const cleanColumn = typeof column === 'string' ? column.trim() : '';
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  const cleanYAxis = typeof yAxisLabel === 'string' ? yAxisLabel.trim() : '';
  if (!cleanColumn || cleanColumn.length > 200 || !cleanTitle || cleanTitle.length > 200
    || !cleanYAxis || cleanYAxis.length > 200) {
    throw new Error('Figure column, title and y-axis label must each contain 1 to 200 characters.');
  }
  if (typeof svg !== 'string' || !svg) throw new Error('The exact SVG bytes are required.');
  const observations = validateRows(rows);
  const expectedSvg = buildResearchFigureSvg(cleanColumn, observations, {
    title: cleanTitle, yAxisLabel: cleanYAxis,
  });
  if (svg !== expectedSvg) throw new Error('The SVG does not match the plotted values and labels.');
  const parsedDate = new Date(exportedAt);
  if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString() !== exportedAt) {
    throw new Error('Export time must be an ISO 8601 timestamp.');
  }
  const sourceProvenance = normalizedSource(source);
  const svgSha256 = await sha256ResearchFile(new TextEncoder().encode(svg), subtle);
  const valuesPayload = jsonBytes({ version: 1, column: cleanColumn, observations });
  const valuesSha256 = await sha256ResearchFile(valuesPayload, subtle);
  return {
    format: 'eylo-research-figure-integrity',
    version: 1,
    exported_at: exportedAt,
    figure: {
      file_name: 'research-figure.svg',
      sha256: svgSha256,
      title: cleanTitle,
      y_axis_label: cleanYAxis,
      column: cleanColumn,
      plotted_observations: observations.length,
    },
    plotted_values: {
      algorithm: 'SHA-256',
      sha256: valuesSha256,
      serialization: 'UTF-8 JSON: {version:1,column,observations:[{row,value},...]}',
    },
    source: sourceProvenance,
    limitation: 'Checksums support byte-identity comparisons only. They are not digital signatures, data-quality checks or proof that the scientific interpretation is valid.',
  };
}

/** Verify an exported SVG/values/source tuple against its integrity manifest. */
/** @param {{manifest?:Record<string,any>,svg?:string,column?:string,title?:string,yAxisLabel?:string,rows?:Array<{row:number,value:number}>,source?:Record<string,any>|null,subtle?:SubtleCrypto|null}} [options] */
export async function verifyResearchFigureIntegrity({ manifest, svg, column, title, yAxisLabel, rows, source = null, subtle = globalThis.crypto?.subtle } = {}) {
  const errors = [];
  if (!manifest || manifest.format !== 'eylo-research-figure-integrity' || manifest.version !== 1) {
    return { valid: false, errors: ['Unsupported figure integrity manifest.'] };
  }
  try {
    const expected = await buildResearchFigureVerificationManifest({
      column, title, yAxisLabel, rows, svg, source,
      exportedAt: manifest.exported_at, subtle,
    });
    if (JSON.stringify(expected.figure) !== JSON.stringify(manifest.figure)) errors.push('SVG checksum or figure metadata does not match.');
    if (JSON.stringify(expected.plotted_values) !== JSON.stringify(manifest.plotted_values)) errors.push('Plotted-values checksum or serialization metadata does not match.');
    if (JSON.stringify(expected.source) !== JSON.stringify(manifest.source ?? null)) errors.push('Source-file provenance does not match.');
  } catch (error) {
    errors.push(error?.message || 'Figure integrity could not be verified.');
  }
  return { valid: errors.length === 0, errors };
}

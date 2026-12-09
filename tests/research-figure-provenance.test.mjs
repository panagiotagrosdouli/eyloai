import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { buildResearchFigureSvg } from '../src/lib/research-figure.mjs';
import { buildResearchFigureVerificationManifest, verifyResearchFigureIntegrity } from '../src/lib/research-figure-provenance.mjs';

const rows = [{ row: 2, value: 4.5 }, { row: 5, value: -2 }];
const source = { algorithm: 'SHA-256', file_name: 'study.csv', file_bytes: 64, sha256: 'a'.repeat(64), data_rows: 10, columns: 3 };
const svg = buildResearchFigureSvg('score', rows, { title: 'Scores', yAxisLabel: 'Points' });
const hash = value => createHash('sha256').update(value).digest('hex');

test('figure manifest hashes exact SVG bytes, canonical plotted values and the original source fingerprint', async () => {
  const manifest = await buildResearchFigureVerificationManifest({
    column: 'score', title: 'Scores', yAxisLabel: 'Points', rows, svg, source,
    exportedAt: '2026-12-09T14:00:00.000Z',
  });
  assert.equal(manifest.figure.sha256, hash(svg));
  assert.equal(manifest.plotted_values.sha256, hash(JSON.stringify({ version: 1, column: 'score', observations: rows })));
  assert.equal(manifest.figure.plotted_observations, 2);
  assert.deepEqual(manifest.source, {
    algorithm: 'SHA-256', file_name: 'study.csv', file_bytes: 64, sha256: 'a'.repeat(64),
    data_rows: 10, columns: 3, scope: 'exact original local CSV file bytes',
  });
  assert.equal('observations' in manifest, false, 'the sidecar stores digests, not numeric observations');
  assert.match(manifest.limitation, /not.*proof/);
  assert.deepEqual(await verifyResearchFigureIntegrity({ manifest, svg, column: 'score', title: 'Scores', yAxisLabel: 'Points', rows, source }), { valid: true, errors: [] });
});

test('figure verification detects changed values, SVG bytes, metadata and source identity', async () => {
  const manifest = await buildResearchFigureVerificationManifest({ column: 'score', title: 'Scores', yAxisLabel: 'Points', rows, svg, source });
  const changedRows = [{ row: 2, value: 4.6 }, { row: 5, value: -2 }];
  const changedSvg = buildResearchFigureSvg('score', changedRows, { title: 'Scores', yAxisLabel: 'Points' });
  const valuesResult = await verifyResearchFigureIntegrity({ manifest, svg: changedSvg, column: 'score', title: 'Scores', yAxisLabel: 'Points', rows: changedRows, source });
  assert.equal(valuesResult.valid, false);
  assert.match(valuesResult.errors.join(' '), /does not match/);

  const alteredMetadata = { ...manifest, figure: { ...manifest.figure, column: 'other' } };
  const metadataResult = await verifyResearchFigureIntegrity({ manifest: alteredMetadata, svg, column: 'score', title: 'Scores', yAxisLabel: 'Points', rows, source });
  assert.equal(metadataResult.valid, false);
  assert.match(metadataResult.errors.join(' '), /metadata/);

  const sourceResult = await verifyResearchFigureIntegrity({ manifest, svg, column: 'score', title: 'Scores', yAxisLabel: 'Points', rows, source: { ...source, sha256: 'b'.repeat(64) } });
  assert.equal(sourceResult.valid, false);
  assert.match(sourceResult.errors.join(' '), /Source-file provenance/);
});

test('figure integrity export rejects mismatched SVG, duplicate rows and untrusted source fingerprints', async () => {
  await assert.rejects(() => buildResearchFigureVerificationManifest({ column: 'score', title: 'Scores', yAxisLabel: 'Points', rows, svg: svg + '<!-- changed -->' }), /does not match/);
  await assert.rejects(() => buildResearchFigureVerificationManifest({ column: 'score', title: 'Scores', yAxisLabel: 'Points', rows: [{ row: 2, value: 1 }, { row: 2, value: 2 }], svg }), /unique source row/);
  await assert.rejects(() => buildResearchFigureVerificationManifest({ column: 'score', title: 'Scores', yAxisLabel: 'Points', rows, svg, source: { ...source, sha256: 'bad' } }), /valid SHA-256/);
  await assert.rejects(() => buildResearchFigureVerificationManifest({ column: 'score', title: 'Scores', yAxisLabel: 'Points', rows, svg, subtle: null }), error => error.code === 'RESEARCH_DIGEST_UNAVAILABLE');
});

test('Research Data Lab exposes the optional integrity manifest alongside its editable SVG export', () => {
  const ui = readFileSync(new URL('../src/pages/ResearchDataLab.jsx', import.meta.url), 'utf8');
  assert.match(ui, /buildResearchFigureVerificationManifest\(\{ \.\.\.snapshot, svg \}\)/);
  assert.match(ui, /anchor\.download = 'research-figure-integrity\.json'/);
  assert.match(ui, /aria-label="Export scientific figure integrity manifest"/);
  assert.match(ui, /Digests do not validate scientific claims/);
});

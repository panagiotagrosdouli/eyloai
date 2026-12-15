import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { canonicalRecordId, evaluateQuery, summarize } from '../scripts/lib/discovery-metrics.mjs';

const run = promisify(execFile);
const evaluate = (...args) => run(process.execPath, ['scripts/evaluate-discovery.mjs', ...args]);
const read = async path => JSON.parse(await readFile(path, 'utf8'));
async function dir(t) {
  const path = await mkdtemp(join(tmpdir(), 'eylo-snapshot-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

test('capture stops after gateway quota refusal and never interprets an outage as zero relevance', async t => {
  const path = join(await dir(t), 'snapshot.json');
  let calls = 0;
  const server = createServer((req, res) => {
    calls++;
    res.writeHead(429, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ code: 'DISCOVERY_RATE_LIMITED' }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  await assert.rejects(run(process.execPath, ['scripts/capture-discovery.mjs', path, 'COM-01', 'COM-02'], {
    env: { ...process.env, EYLO_LIVE_BASE_URL: 'http://127.0.0.1:' + server.address().port },
  }), /Retrieval stopped/);
  const snapshot = await read(path);
  assert.equal(calls, 5);
  assert.equal(snapshot.queries.length, 1);
  assert.equal(snapshot.settings.includeSourceLatency, true);
  assert.ok(snapshot.queries[0].source_status.every(source =>
    Number.isInteger(source.latency_ms) && source.latency_ms >= 0
    && source.latency_ms <= snapshot.queries[0].latency_ms));
  assert.throws(() => evaluateQuery({ ...snapshot.queries[0], judgments: [] }), /No available providers/);
  await assert.rejects(evaluate('template', path, path + '.labels'), /Incomplete/);
});

test('frozen synthetic snapshot round trips, rejects changed inputs and credits each DOI once', async t => {
  const path = join(await dir(t), 'data.json');
  const labels = path + '.labels';
  const query = { id: 'a', query: 'fixture', domain: 'engineering', intent: 'review', latency_ms: 55,
    results: [{ doi: 'doi:10.1234/AB' }, { doi: 'https://doi.org/10.1234%2Fab' }] };
  await writeFile(path, JSON.stringify({ queries: [query] }));
  await evaluate('template', path, labels);
  const payload = await read(labels);
  assert.equal(payload.judgments.length, 1);
  assert.equal(payload.judgments[0].record_id, 'doi:10.1234/ab');
  Object.assign(payload.judgments[0], { annotator: 'fixture', grade: 2 });
  await writeFile(labels, JSON.stringify(payload));
  await assert.rejects(evaluate('evaluate', path, labels, path + '.report'), /Missing judgment justification/);
  payload.judgments[0].note = 'Synthetic fixture: both DOI spellings identify the same deliberately relevant record.';
  await writeFile(labels, JSON.stringify(payload));
  await evaluate('evaluate', path, labels, path + '.report');
  const report = await read(path + '.report');
  assert.equal(report.snapshot_sha256, payload.snapshot_sha256);
  assert.equal(report.overall.precision_at_10, 0.1);
  assert.equal(report.overall.duplicate_rate_at_10, 0.5);
  assert.equal(report.by_domain.engineering.latency_p95_ms, 55);
  query.query = 'different';
  await writeFile(path, JSON.stringify({ queries: [query] }));
  await assert.rejects(evaluate('evaluate', path, labels), /Snapshot mismatch/);
});

test('availability and nearest-rank percentiles omit missing measurements and retain zeros', () => {
  const base = { results: [], judgments: [] };
  const rows = [0, 30, 50, null].map(latency_ms => evaluateQuery({ ...base, latency_ms }));
  rows.push(evaluateQuery({ ...base, source_status: [
    { label: 'A', status: 'available' }, { label: 'B', status: 'unavailable' },
  ] }));
  const result = summarize(rows);
  assert.equal(result.timed_queries, 3);
  assert.equal(result.latency_p50_ms, 30);
  assert.equal(result.latency_p95_ms, 50);
  assert.equal(result.mean_provider_availability, 0.5);
  assert.equal(result.queries_with_provider_status, 1);
  assert.equal(summarize([rows[3]]).latency_p95_ms, null);
  assert.throws(() => evaluateQuery({ ...base, latency_ms: -1 }), /Invalid/);
  assert.throws(() => evaluateQuery({ ...base, judgments: [{ record_id: 'id:a', grade: [2] }] }), /Grades/);
  assert.equal(canonicalRecordId({ doi: 'invalid', id: 'X' }), 'id:x');
});


test('capture reserves a new destination before making any gateway requests', async t => {
  const path = join(await dir(t), 'existing.json');
  const original = '{"existing":true}\n';
  await writeFile(path, original);
  let calls = 0;
  const server = createServer((req, res) => {
    calls++;
    res.writeHead(429, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ code: 'DISCOVERY_RATE_LIMITED' }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const env = { ...process.env, EYLO_LIVE_BASE_URL: 'http://127.0.0.1:' + server.address().port };
  await assert.rejects(run(process.execPath, ['scripts/capture-discovery.mjs', path, 'COM-01'], { env }), /EEXIST/);
  assert.equal(await readFile(path, 'utf8'), original);
  await assert.rejects(run(process.execPath, ['scripts/capture-discovery.mjs', join(path, 'nested.json'), 'COM-01'], { env }), /ENOTDIR/);
  assert.equal(calls, 0);
});

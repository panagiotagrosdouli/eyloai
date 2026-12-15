import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../scripts/evaluate-discovery.mjs', import.meta.url));
const reviewCli = fileURLToPath(new URL('../scripts/discovery-review.mjs', import.meta.url));
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const write = (path, value) => writeFileSync(path, JSON.stringify(value));
const run = (script, ...args) => execFileSync(process.execPath, [script, ...args], { encoding: 'utf8' });
const fail = (pattern, script, ...args) => {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, pattern);
  assert.equal(result.stdout, '');
};

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'eylo-benchmark-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = name => join(dir, name + '.json');
  const snapshot = { queries: [{ id: 'q1', query: 'Synthetic question', domain: 'test', intent: 'test',
    results: [{ id: 'a', title: 'A', year: 2020, url: 'https://example.test/a' }],
    candidate_pool: [{ id: 'a', title: 'A', year: 2020, url: 'https://example.test/a' }, { id: 'b', title: 'B' }] }] };
  write(path('snapshot'), snapshot);
  return { path, snapshot };
}

test('direct comparative template, scoring, provenance and report no-overwrite', t => {
  const { path } = fixture(t);
  run(cli, 'template', path('snapshot'), path('labels'));
  const labels = read(path('labels'));
  assert.equal(labels.judgments.length, 2);
  assert.ok(labels.judgments.every(row => row.grade === null));
  labels.judgments = labels.judgments.map(row => ({ ...row, grade: row.record_id === 'id:a' ? 2 : 1, annotator: 'synthetic', note: 'fixture' }));
  write(path('labels'), labels);
  const stdout = JSON.parse(run(cli, 'evaluate', path('snapshot'), path('labels'), path('report')));
  const report = read(path('report'));
  assert.equal(report.judgment_pool, 'explicit-comparative');
  assert.equal(report.per_query[0].judgment_pool_size, 2);
  assert.equal(report.overall.precision_at_10, 0.1);
  assert.deepEqual(stdout.uncertainty, report.uncertainty);
  const original = readFileSync(path('snapshot'), 'utf8');
  fail(/EEXIST/, cli, 'evaluate', path('snapshot'), path('labels'), path('snapshot'));
  fail(/EEXIST/, cli, 'evaluate', path('snapshot'), path('labels'), path('report'));
  assert.equal(readFileSync(path('snapshot'), 'utf8'), original);
  assert.deepEqual(read(path('report')), report);
  for (const [field, value] of [['title', 'Changed'], ['url', 'https://example.test/wrong'], ['year', 2025], ['query', 'Other'], ['note', '']]) {
    const changed = { ...labels, judgments: labels.judgments.map((row, i) => i ? row : { ...row, [field]: value }) };
    write(path('changed'), changed);
    fail(field === 'note' ? /Missing judgment justification/ : /Altered judgment evidence metadata/, cli, 'evaluate', path('snapshot'), path('changed'), path('rejected'));
    assert.equal(existsSync(path('rejected')), false);
  }
});

test('independent reviewers and adjudication produce a compatible frozen comparative report', t => {
  const { path } = fixture(t);
  for (const reviewer of ['r1', 'r2']) {
    run(reviewCli, 'template', path('snapshot'), reviewer, path(reviewer));
    const packet = read(path(reviewer));
    packet.judgments = packet.judgments.map(row => ({ ...row, grade: row.record_id === 'id:b' ? 0 : reviewer === 'r1' ? 2 : 1, note: 'synthetic fixture' }));
    write(path(reviewer), packet);
  }
  run(reviewCli, 'compare', path('snapshot'), path('r1'), path('r2'), path('agreement'));
  const comparison = read(path('agreement'));
  assert.equal(comparison.agreement.disagreements, 1);
  write(path('adjudication'), { snapshot_sha256: comparison.snapshot_sha256, review_sha256: comparison.review_sha256, adjudicator: 'r3', judgments: [{ query_id: 'q1', record_id: 'id:a', grade: 2, note: 'synthetic decision' }] });
  run(reviewCli, 'finalize', path('snapshot'), path('r1'), path('r2'), path('adjudication'), path('final'));
  run(cli, 'evaluate', path('snapshot'), path('final'), path('report'));
  assert.equal(read(path('report')).overall.ndcg_at_10, 1);
});

test('mixed protocols and empty snapshots fail before creating an annotation file', t => {
  const { path, snapshot } = fixture(t);
  write(path('mixed'), { queries: [...snapshot.queries, { id: 'q2', results: [] }] });
  fail(/mixed judgment-pool protocols/, cli, 'template', path('mixed'), path('labels'));
  write(path('empty'), { queries: [] });
  fail(/Retrieval must have/, cli, 'template', path('empty'), path('labels'));
  assert.equal(existsSync(path('labels')), false);
});

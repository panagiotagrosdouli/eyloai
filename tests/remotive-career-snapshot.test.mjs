import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import { normalizeRemotivePayload, refreshRemotiveSnapshot, writeSnapshotAtomically } from '../scripts/update-remotive-snapshot.mjs';
import { parseRemotiveSnapshot } from '../src/lib/remotive-feed.mjs';

test('Remotive snapshots keep source links and normalize HTML descriptions', () => {
  const snapshot = normalizeRemotivePayload({
    jobs: [{
      id: 42,
      title: '&lt;h2&gt;Research data scientist&lt;/h2&gt;',
      company_name: 'Example Lab',
      url: 'https://remotive.com/remote-jobs/data/role-42',
      candidate_required_location: 'Worldwide',
      description: '&lt;p&gt;Build careful models &amp; reports&lt;/p&gt;&lt;script&gt;alert(1)&lt;/script&gt;',
      salary: '$80,000',
      publication_date: '2026-11-06T09:00:00',
    }],
  }, '2026-11-07T00:00:00.000Z');

  assert.equal(snapshot.source, 'Remotive');
  assert.equal(snapshot.provider_delay_hours, 24);
  assert.equal(snapshot.retrieved_at, '2026-11-07T00:00:00.000Z');
  assert.equal(snapshot.items[0].id, 'remotive-42');
  assert.equal(snapshot.items[0].title, 'Research data scientist');
  assert.equal(snapshot.items[0].description, 'Build careful models & reports');
  assert.equal(snapshot.items[0].source_url, 'https://remotive.com/remote-jobs/data/role-42');
});

test('Remotive snapshots reject untrusted links and empty unusable responses', () => {
  assert.throws(() => normalizeRemotivePayload({ jobs: [{ id: 1, title: 'Role', url: 'https://example.org/job/1' }] }), /no usable listings/);
  assert.throws(() => normalizeRemotivePayload({ data: [] }), /invalid jobs payload/);
});

test('Remotive snapshots cap descriptions and accept only HTTPS source URLs', () => {
  const longDescription = 'x'.repeat(1500);
  const snapshot = normalizeRemotivePayload({
    jobs: [
      { id: 1, title: 'Role', url: 'http://remotive.com/remote-jobs/role-1', description: longDescription },
      { id: 2, title: 'Role', url: 'https://www.remotive.com/remote-jobs/role-2', description: longDescription },
    ],
  });
  assert.equal(snapshot.items.length, 1);
  assert.equal(snapshot.items[0].description.length, 1200);
  assert.equal(snapshot.items[0].source_url, 'https://www.remotive.com/remote-jobs/role-2');
});

test('provider IDs deduplicate while valid unique jobs and original details survive', () => {
  const snapshot = normalizeRemotivePayload({ jobs: [
    { id: 7, title: 'Research analyst', company_name: 'Lab', url: 'https://remotive.com/remote-jobs/research/7', candidate_required_location: 'Europe', salary: '', job_type: 'full_time', publication_date: '2026-11-29T10:00:00' },
    { id: 7, title: 'Research analyst', company_name: 'Lab', url: 'https://remotive.com/remote-jobs/research/7', candidate_required_location: 'Europe', salary: '€48,000–€55,000', job_type: 'full_time', publication_date: '2026-11-29T10:00:00' },
    { id: 8, title: 'Worldwide scientist', url: 'https://remotive.com/remote-jobs/science/8', candidate_required_location: 'Worldwide', publication_date: '2026-11-28T10:00:00' },
  ] }, '2026-11-30T00:00:00.000Z');

  assert.deepEqual(snapshot.items.map(item => item.id), ['remotive-7', 'remotive-8']);
  assert.equal(snapshot.items[0].salary, '€48,000–€55,000');
  assert.equal(snapshot.items[0].country, 'Europe');
  assert.equal(snapshot.items[1].location_scope, 'worldwide');
  assert.equal(snapshot.items[1].country, 'Worldwide');
  assert.equal(snapshot.items[1].salary, '');
  assert.equal(snapshot.items[1].job_type, '');
  assert.equal(snapshot.items[1].deadline, '');
});

test('expired provider listings are removed without treating old publication dates as expiry', () => {
  const snapshot = normalizeRemotivePayload({ jobs: [
    { id: 1, title: 'Expired role', url: 'https://remotive.com/remote-jobs/expired/1', publication_date: '2026-11-01', deadline: '2026-11-30' },
    { id: 3, title: 'Deadline later today', url: 'https://remotive.com/remote-jobs/today/3', deadline: '2026-12-01' },
    { id: 2, title: 'Still listed role', url: 'https://remotive.com/remote-jobs/current/2', publication_date: '2026-10-01' },
  ] }, '2026-12-01T00:00:00.000Z', Date.parse('2026-12-01T00:00:00.000Z'));
  assert.deepEqual(snapshot.items.map(item => item.id), ['remotive-2', 'remotive-3']);
});

test('merge markers and malformed JSON fail closed', () => {
  assert.throws(() => parseRemotiveSnapshot('{\n<<<<<<< main\n{}\n=======\n{}\n>>>>>>> feed\n'), /conflict markers/);
  assert.throws(() => parseRemotiveSnapshot('{"source": "Remotive",'), /malformed JSON/);
});

test('generated career snapshots stay isolated on the data branch instead of app source', () => {
  const workflow = readFileSync(new URL('../.github/workflows/remotive-jobs.yml', import.meta.url), 'utf8');
  const trackedFiles = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0');

  assert.match(workflow, /ref: main/);
  assert.match(workflow, /ref: career-feed\s+path: feed-data/);
  assert.match(workflow, /node scripts\/update-remotive-snapshot\.mjs feed-data\/remotive-jobs\.json/);
  assert.match(workflow, /working-directory: feed-data/);
  assert.match(workflow, /git add remotive-jobs\.json[\s\S]*git push origin HEAD:career-feed/);
  assert.doesNotMatch(workflow, /pull_request:/);
  assert.equal(trackedFiles.includes('remotive-jobs.json'), false);
});

test('provider failure leaves the last valid snapshot byte-for-byte unchanged', async () => {
  const directory = await mkdtemp(join(process.cwd(), '.remotive-test-'));
  const target = join(directory, 'remotive-jobs.json');
  const oldSnapshot = normalizeRemotivePayload({ jobs: [{
    id: 11, title: 'Last valid job', url: 'https://remotive.com/remote-jobs/last-valid/11',
  }] }, new Date().toISOString());
  const oldText = JSON.stringify(oldSnapshot, null, 2) + '\n';
  await writeFile(target, oldText);
  try {
    await assert.rejects(refreshRemotiveSnapshot(target, {
      fetchImpl: async () => ({ ok: false, status: 503 }),
    }), /503/);
    assert.equal(await readFile(target, 'utf8'), oldText);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('interrupted atomic replacement leaves the prior snapshot intact and removes temporary data', async () => {
  const directory = await mkdtemp(join(process.cwd(), '.remotive-test-'));
  const target = join(directory, 'remotive-jobs.json');
  const oldSnapshot = normalizeRemotivePayload({ jobs: [{
    id: 12, title: 'Last committed job', url: 'https://remotive.com/remote-jobs/committed/12',
  }] }, new Date().toISOString());
  const newSnapshot = normalizeRemotivePayload({ jobs: [{
    id: 13, title: 'Uncommitted replacement', url: 'https://remotive.com/remote-jobs/replacement/13',
  }] }, new Date().toISOString());
  const oldText = JSON.stringify(oldSnapshot, null, 2) + '\n';
  await writeFile(target, oldText);
  try {
    await assert.rejects(writeSnapshotAtomically(target, newSnapshot, {
      renameImpl: async () => { throw new Error('simulated interruption before atomic rename'); },
    }), /simulated interruption/);
    assert.equal(await readFile(target, 'utf8'), oldText);
    assert.deepEqual(await readdir(directory), ['remotive-jobs.json']);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('malformed provider JSON is a refresh failure and preserves the previous feed', async () => {
  const directory = await mkdtemp(join(process.cwd(), '.remotive-test-'));
  const target = join(directory, 'remotive-jobs.json');
  const oldSnapshot = normalizeRemotivePayload({ jobs: [{
    id: 14, title: 'Existing feed job', url: 'https://remotive.com/remote-jobs/existing/14',
  }] }, new Date().toISOString());
  const oldText = JSON.stringify(oldSnapshot, null, 2) + '\n';
  await writeFile(target, oldText);
  try {
    await assert.rejects(refreshRemotiveSnapshot(target, {
      fetchImpl: async () => ({ ok: true, json: async () => { throw new SyntaxError('invalid JSON'); } }),
    }), /invalid JSON/);
    assert.equal(await readFile(target, 'utf8'), oldText);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

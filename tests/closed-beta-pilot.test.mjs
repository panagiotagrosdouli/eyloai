import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { MAX_INPUT_BYTES, QUESTIONS, TASKS, summarizePilot } from '../scripts/evaluate-closed-beta-pilot.mjs';

const cli = fileURLToPath(new URL('../scripts/evaluate-closed-beta-pilot.mjs', import.meta.url));
const sha = '0123456789abcdef0123456789abcdef01234567';
const skipped = () => ({ status: 'skipped', seconds: null, critical_error: false });
const completed = seconds => ({ status: 'completed', seconds, critical_error: false });
const failed = seconds => ({ status: 'failed', seconds, critical_error: true });
function observation(task = skipped(), questionnaire = null) {
  return {
    opt_in: true,
    tasks: Object.fromEntries(TASKS.map(taskId => [taskId, { ...task }])),
    questionnaire,
  };
}
const questionnaire = rating => Object.fromEntries(QUESTIONS.map(id => [id, rating]));
const payload = (...observations) => ({ schema_version: 1, candidate_sha: sha, mode: 'synthetic', observations });
const run = input => spawnSync(process.execPath, [cli], { input, encoding: 'utf8' });

test('synthetic summary is deterministic and keeps completed, failed and skipped in denominators', () => {
  const input = payload(
    observation(completed(20), questionnaire(1)),
    observation(failed(900), null),
    observation(skipped(), { ...questionnaire(4), inference_clarity: null }),
    observation(completed(25), questionnaire(5)),
  );
  const summary = summarizePilot(input);
  assert.deepEqual(summary, summarizePilot(structuredClone(input)));
  assert.equal(summary.candidate_sha, sha);
  assert.equal(summary.data_mode, 'synthetic');
  assert.equal(summary.observation_count, 4);
  assert.deepEqual(summary.tasks.inspect_evidence, {
    denominator: 4, completed: 2, failed: 1, skipped: 1, critical_errors: 1, completed_median_seconds: 22.5,
  });
  assert.deepEqual(summary.questionnaire.inference_clarity, {
    denominator: 4, responses: 2, not_answered: 2, median_rating: 3,
  });
  assert.deepEqual(summary.questionnaire.navigation_clarity, {
    denominator: 4, responses: 3, not_answered: 1, median_rating: 4,
  });
  assert.equal('observations' in summary, false);
  assert.equal('decision' in summary, false);
});

test('no successes and no ratings stay missing rather than zero or implicitly positive', () => {
  const summary = summarizePilot(payload(observation()));
  assert.deepEqual(summary.tasks.save_and_plan, {
    denominator: 1, completed: 0, failed: 0, skipped: 1, critical_errors: 0, completed_median_seconds: null,
  });
  assert.deepEqual(summary.questionnaire.permission_clarity, {
    denominator: 1, responses: 0, not_answered: 1, median_rating: null,
  });
});

test('only explicit modes, exact commit and opted-in rows are accepted', () => {
  const normal = payload(observation());
  for (const [invalid, expected] of [
    [{ ...normal, mode: 'production' }, /explicit_data_mode_required/],
    [{ ...normal, candidate_sha: '01234567' }, /full_candidate_sha_required/],
    [{ ...normal, candidate_sha: sha + '\n' }, /full_candidate_sha_required/],
    [{ ...normal, schema_version: 2 }, /unsupported_schema_version/],
    [{ ...normal, observations: [] }, /invalid_observation_count/],
    [{ ...normal, observations: Array.from({ length: 51 }, () => observation()) }, /invalid_observation_count/],
    [payload({ ...observation(), opt_in: false }), /explicit_opt_in_required/],
  ]) assert.throws(() => summarizePilot(invalid), expected);
  assert.throws(() => summarizePilot({ ...normal, mode: 'opt-in-pseudonymous' }), /invalid_observation_count/);
  const optedIn = {
    ...payload(...Array.from({ length: 5 }, () => observation())), mode: 'opt-in-pseudonymous',
  };
  assert.equal(summarizePilot(optedIn).observation_count, 5);
});

test('unknown columns and inconsistent or out-of-range values are rejected', () => {
  const expectTask = (task, error) => assert.throws(
    () => summarizePilot(payload({ ...observation(), tasks: { ...observation().tasks, find_sources: task } })), error,
  );
  expectTask(completed(1801), /invalid_attempt_duration/);
  expectTask(completed(0), /invalid_attempt_duration/);
  expectTask(completed(5.5), /invalid_attempt_duration/);
  expectTask({ ...skipped(), seconds: 1 }, /invalid_skipped_task/);
  expectTask({ ...skipped(), critical_error: true }, /invalid_skipped_task/);
  expectTask({ ...completed(20), critical_error: true }, /critical_error_cannot_complete/);
  expectTask({ ...completed(20), observer_notes: 'not allowed' }, /invalid_task_observation/);
  assert.throws(() => summarizePilot(payload(observation(skipped(), questionnaire(6)))), /invalid_rating/);
  assert.throws(() => summarizePilot(payload({ ...observation(), tasks: {} })), /invalid_task_set/);
  assert.throws(() => summarizePilot(payload({ ...observation(), participant_id: 'not allowed' })), /invalid_observation/);
});

test('actual CLI accepts only stdin and exposes no observation or free text in stdout/stderr', () => {
  const unusedArg = spawnSync(process.execPath, [cli, 'private-path-must-not-be-echoed'], { encoding: 'utf8' });
  assert.equal(unusedArg.status, 1);
  assert.equal(unusedArg.stderr, 'Pilot input rejected: use_stdin_only\n');
  const accepted = run(JSON.stringify(payload(observation(completed(12), questionnaire(4)))));
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.equal(accepted.stderr, '');
  assert.equal(JSON.parse(accepted.stdout).tasks.find_sources.completed_median_seconds, 12);
  assert.equal(JSON.parse(accepted.stdout).data_mode, 'synthetic');

  const invalid = run(JSON.stringify(payload({ ...observation(), notes: 'private-marker-do-not-echo' })));
  assert.equal(invalid.status, 1);
  assert.equal(invalid.stdout, '');
  assert.equal(invalid.stderr, 'Pilot input rejected: invalid_observation\n');
  const malformed = run('{"private-marker-do-not-echo":');
  assert.equal(malformed.status, 1);
  assert.equal(malformed.stdout, '');
  assert.equal(malformed.stderr, 'Pilot input rejected: invalid_json\n');
});

test('CLI rejects oversized and malformed UTF-8 input without printing raw data', () => {
  const oversize = run(Buffer.alloc(MAX_INPUT_BYTES + 1, ' '));
  assert.equal(oversize.status, 1);
  assert.equal(oversize.stdout, '');
  assert.equal(oversize.stderr, 'Pilot input rejected: input_too_large\n');
  const malformedUtf8 = run(Buffer.from([0xc3, 0x28]));
  assert.equal(malformedUtf8.status, 1);
  assert.equal(malformedUtf8.stderr, 'Pilot input rejected: invalid_json\n');
});

test('the published protocol example is executable and remains marked synthetic', async () => {
  const protocol = (await readFile(new URL('../docs/release/closed-beta-evaluation-protocol.md', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
  const example = protocol.match(/<<'JSON'\n([\s\S]+?)\nJSON\n/);
  assert.ok(example, 'protocol contains a runnable stdin fixture');
  const executed = run(example[1]);
  assert.equal(executed.status, 0, executed.stderr);
  const summary = JSON.parse(executed.stdout);
  assert.equal(summary.data_mode, 'synthetic');
  assert.equal(summary.tasks.find_sources.completed, 1);
  assert.equal(summary.tasks.inspect_evidence.failed, 1);
  assert.equal(summary.tasks.save_and_plan.skipped, 1);
  assert.equal(summary.tasks.review_lesson.skipped, 1);
  assert.equal(summary.questionnaire.learning_usefulness.median_rating, null);
});

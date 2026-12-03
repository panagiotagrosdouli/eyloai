import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TASKS = Object.freeze([
  'find_sources', 'inspect_evidence', 'save_and_plan', 'export_citation', 'find_researcher', 'review_lesson',
]);
export const QUESTIONS = Object.freeze([
  'navigation_clarity', 'provenance_clarity', 'inference_clarity', 'permission_clarity', 'learning_usefulness',
]);
export const MAX_INPUT_BYTES = 64 * 1024;
const MAX_ROWS = 50;
const MODES = new Set(['synthetic', 'opt-in-pseudonymous']);
const TASK_STATES = new Set(['completed', 'failed', 'skipped']);

class PilotInputError extends Error {}

function assertInput(condition, code) {
  if (!condition) throw new PilotInputError(code);
}

function hasFields(value, fields) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === fields.length
    && fields.every(field => Object.hasOwn(value, field));
}

function integerBetween(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function readRecord(record) {
  assertInput(hasFields(record, ['opt_in', 'tasks', 'questionnaire']), 'invalid_observation');
  assertInput(record.opt_in === true, 'explicit_opt_in_required');
  assertInput(hasFields(record.tasks, TASKS), 'invalid_task_set');
  for (const id of TASKS) {
    const task = record.tasks[id];
    assertInput(hasFields(task, ['status', 'seconds', 'critical_error']), 'invalid_task_observation');
    assertInput(TASK_STATES.has(task.status) && typeof task.critical_error === 'boolean', 'invalid_task_observation');
    if (task.status === 'skipped') {
      assertInput(task.seconds === null && task.critical_error === false, 'invalid_skipped_task');
    } else {
      assertInput(integerBetween(task.seconds, 1, 1800), 'invalid_attempt_duration');
      assertInput(task.status === 'failed' || !task.critical_error, 'critical_error_cannot_complete');
    }
  }
  if (record.questionnaire !== null) {
    assertInput(hasFields(record.questionnaire, QUESTIONS), 'invalid_questionnaire');
    for (const id of QUESTIONS) {
      const rating = record.questionnaire[id];
      assertInput(rating === null || integerBetween(rating, 1, 5), 'invalid_rating');
    }
  }
}

function median(values) {
  if (!values.length) return null;
  const ordered = values.toSorted((a, b) => a - b);
  const mid = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[mid] : (ordered[mid - 1] + ordered[mid]) / 2;
}

export function summarizePilot(input) {
  assertInput(hasFields(input, ['schema_version', 'candidate_sha', 'mode', 'observations']), 'invalid_document');
  assertInput(input.schema_version === 1, 'unsupported_schema_version');
  assertInput(typeof input.candidate_sha === 'string' && input.candidate_sha.length === 40 && /^[a-f0-9]{40}$/.test(input.candidate_sha), 'full_candidate_sha_required');
  assertInput(MODES.has(input.mode), 'explicit_data_mode_required');
  const minRows = input.mode === 'synthetic' ? 1 : 5;
  assertInput(Array.isArray(input.observations) && integerBetween(input.observations.length, minRows, MAX_ROWS), 'invalid_observation_count');
  input.observations.forEach(readRecord);

  const denominator = input.observations.length;
  const tasks = Object.fromEntries(TASKS.map(id => {
    const observations = input.observations.map(record => record.tasks[id]);
    const completed = observations.filter(task => task.status === 'completed');
    const failed = observations.filter(task => task.status === 'failed');
    return [id, {
      denominator,
      completed: completed.length,
      failed: failed.length,
      skipped: denominator - completed.length - failed.length,
      critical_errors: failed.filter(task => task.critical_error).length,
      completed_median_seconds: median(completed.map(task => task.seconds)),
    }];
  }));
  const questionnaire = Object.fromEntries(QUESTIONS.map(id => {
    const ratings = input.observations.map(record => record.questionnaire?.[id]).filter(rating => rating != null);
    return [id, {
      denominator,
      responses: ratings.length,
      not_answered: denominator - ratings.length,
      median_rating: median(ratings),
    }];
  }));

  return {
    schema_version: 1,
    candidate_sha: input.candidate_sha,
    data_mode: input.mode,
    observation_count: denominator,
    interpretation: 'Descriptive only. Requires human review; no release or scientific-validity decision.',
    tasks,
    questionnaire,
  };
}

export async function pilotCli(stdin, stdout, stderr) {
  try {
    const chunks = [];
    let bytes = 0;
    for await (const chunk of stdin) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buffer.length;
      assertInput(bytes <= MAX_INPUT_BYTES, 'input_too_large');
      chunks.push(buffer);
    }
    let input;
    try {
      input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    } catch {
      throw new PilotInputError('invalid_json');
    }
    const result = summarizePilot(input);
    stdout.write(JSON.stringify(result, null, 2) + '\n');
    return 0;
  } catch (error) {
    // Never echo parse errors, paths, input values, or raw observations.
    stderr.write('Pilot input rejected: ' + (error instanceof PilotInputError ? error.message : 'unreadable_input') + '\n');
    return 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  if (process.argv.length !== 2) {
    process.stderr.write('Pilot input rejected: use_stdin_only\n');
    process.exitCode = 1;
  } else {
    process.exitCode = await pilotCli(process.stdin, process.stdout, process.stderr);
  }
}

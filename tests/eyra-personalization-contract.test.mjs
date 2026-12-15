import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDailyMission } from '../src/lib/eyra-personalization-contract.mjs';

const validMission = () => ({
  headline: 'Advance the project evidence review',
  motivation: 'Small steps add up.',
  tasks: [
    { task: 'Read one selected paper', type: 'read', estimated_minutes: 15 },
    { task: 'Search the missing method term', type: 'discover', estimated_minutes: 20 },
    { task: 'Draft one paragraph for the project', type: 'write', estimated_minutes: 25 },
  ],
});

test('accepts exactly three bounded, typed, time-limited mission actions', () => {
  assert.deepEqual(normalizeDailyMission(validMission()), validMission());
});

test('rejects incomplete or malformed AI output rather than claiming mission success', () => {
  const invalid = [
    null,
    { ...validMission(), tasks: validMission().tasks.slice(0, 2) },
    { ...validMission(), tasks: [...validMission().tasks, validMission().tasks[0]] },
    { ...validMission(), tasks: [{ ...validMission().tasks[0], type: 'invented' }, ...validMission().tasks.slice(1)] },
    { ...validMission(), tasks: [{ ...validMission().tasks[0], estimated_minutes: 9 }, ...validMission().tasks.slice(1)] },
    { ...validMission(), tasks: [{ ...validMission().tasks[0], estimated_minutes: 10.5 }, ...validMission().tasks.slice(1)] },
    { ...validMission(), headline: ' '.repeat(181) },
  ];
  for (const value of invalid) {
    assert.throws(() => normalizeDailyMission(value), /did not match the required structure/);
  }
});

test('normalizes whitespace and omits unexpected model fields', () => {
  const value = validMission();
  value.headline = '  Evidence first  ';
  value.tasks[0].task = '  Read the selected abstract  ';
  value.unrequested_private_field = 'discarded';
  assert.deepEqual(normalizeDailyMission(value), {
    headline: 'Evidence first',
    motivation: validMission().motivation,
    tasks: [
      { task: 'Read the selected abstract', type: 'read', estimated_minutes: 15 },
      ...validMission().tasks.slice(1),
    ],
  });
});

test('sparse task arrays cannot masquerade as three valid tasks', () => {
  const mission = validMission();
  delete mission.tasks[1];
  assert.throws(() => normalizeDailyMission(mission), /did not match the required structure/);
});

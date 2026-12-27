import test from 'node:test';
import assert from 'node:assert/strict';
import { getPersonaJourney, PERSONA_JOURNEY_ORDER } from '../src/lib/persona-journeys.mjs';

test('every supported persona has a complete, actionable five-stage path', () => {
  for (const type of PERSONA_JOURNEY_ORDER) {
    const journey = getPersonaJourney(type);
    assert.ok(journey.label);
    assert.equal(journey.stages.length, 5);
    for (const stage of journey.stages) {
      assert.ok(stage.label);
      assert.ok(stage.detail);
      assert.ok(stage.action);
      assert.match(stage.href, /^\//);
    }
  }
});

test('unknown roles fall back to a research path without inventing a route', () => {
  const journey = getPersonaJourney('unknown-role');
  assert.equal(journey.label, 'Researcher / PhD');
  assert.equal(journey.stages[0].href, '/research-journey');
});

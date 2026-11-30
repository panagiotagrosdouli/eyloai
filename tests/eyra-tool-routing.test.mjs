import test from 'node:test';
import assert from 'node:assert/strict';
import { routeEyraTools } from '../server/eyra-tool-routing.mjs';
import { PROJECT_TOOLS } from '../server/eyra-tool-registry.mjs';

const names = (prompt, options) => routeEyraTools(prompt, PROJECT_TOOLS, options).tools.map(tool => tool.name);

test('clear workspace intents expose only the relevant allowlisted tools', () => {
  assert.deepEqual(names('List my notes, tasks, and calendar events.'), [
    'notes.list', 'tasks.list', 'calendar.list_events', 'notes.search',
  ]);
  assert.deepEqual(names('List my courses and quizzes.'), [
    'learning.list_flashcard_decks', 'learning.list_lessons', 'learning.list_progress',
    'learning.list_courses', 'learning.list_quizzes',
  ]);
});

test('multi-intent Greeklish requests expose all matching scholarly capabilities', () => {
  const route = routeEyraTools('Vres papers, erevnites kai funding gia explainable AI', PROJECT_TOOLS);
  assert.deepEqual(route.intents, ['papers', 'funding', 'researchers']);
  assert.equal(route.strategy, 'rules_then_model');
  assert.ok(route.tools.some(tool => tool.name === 'research.search_publications'));
  assert.ok(route.tools.some(tool => tool.name === 'research.list_saved_researchers'));
  assert.ok(route.tools.some(tool => tool.name === 'funding.list_saved_opportunities'));
  assert.equal(route.tools.length, 6);
});

test('Greek and Greeklish intents expose private goals, habits, and time tracking readers', () => {
  assert.deepEqual(names('Deikse mou stoxous kai synitheies kai ton xrono pou katagrapsa'), [
    'goals.list', 'habits.list', 'time_entries.list',
  ]);
  assert.deepEqual(names('Show my goals and time tracking entries'), ['goals.list', 'time_entries.list']);
});

test('workspace meeting and notification requests can be combined', () => {
  const route = routeEyraTools('Deikse tis synantiseis kai tis eidopoiiseis mou', PROJECT_TOOLS);
  assert.deepEqual(route.intents, ['meetings', 'notifications']);
  assert.deepEqual(route.tools.map(tool => tool.name), ['meetings.list', 'notifications.list']);
});

test('Greek and Greeklish team requests expose the team reader', () => {
  assert.deepEqual(names('Deikse tis omades mou kai ta teams pou symmetexo'), ['teams.list']);
  assert.deepEqual(names('List my team memberships'), ['teams.list']);
});

test('explicit Greek and Greeklish memory requests expose consented memory retrieval', () => {
  assert.deepEqual(names('Ti thimase gia ta research preferences mou?'), ['memory.search']);
  assert.deepEqual(names('What do you remember about my preferences?'), ['memory.search']);
});

test('write tools are exposed only for explicit current-turn write intents', () => {
  assert.equal(names('What would be a good project for this work?').includes('project.create'), false);
  assert.equal(names('Create a project about reproducibility.', { requestedWrites: { project: true } }).includes('project.create'), true);
  assert.equal(names('Save this paper to my Library.', { requestedWrites: { paper: true } }).includes('library.save_paper'), true);
});

test('ambiguous prompts retain model-based selection and previews expose write tools only', () => {
  const fallback = routeEyraTools('Can you help me think this through?', PROJECT_TOOLS);
  assert.equal(fallback.strategy, 'model_fallback');
  assert.deepEqual(fallback.tools, PROJECT_TOOLS);
  assert.deepEqual(names('Create a project about reproducibility.', {
    requestedWrites: { project: true }, preview: true,
  }), ['project.create']);
});
